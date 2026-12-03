#!/usr/bin/env bash
# Run against the disposable, migrated CI fixture. Values are synthetic.
# Releasing a Coach spend hold keeps the row: it stops counting toward spend, keeps counting
# toward the per-minute request limit, and never outweighs a cost recorded for the hold.
set -euo pipefail
: "${PGDATABASE:?Set PGDATABASE to the disposable test database}"
if [[ "$PGDATABASE" != fuelwell_test || "$PGHOST" != 127.0.0.1 ]]; then
  echo "This fixture requires the local fuelwell_test database." >&2
  exit 1
fi
work_dir=$(mktemp -d)
trap 'rm -rf -- "$work_dir"' EXIT
psql_test() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }

# Each ceiling is 10 cents. Member 31 is alone on plan 41 (rate), 32 and 33 share plan 42
# (spend), 34 is alone on plan 43 (unpriced settlements), 35 on plan 44 (age, purge, race).
psql_test <<'SQL'
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000031','keep-rate@example.invalid'),
  ('00000000-0000-4000-8000-000000000032','keep-spend-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000033','keep-spend-b@example.invalid'),
  ('00000000-0000-4000-8000-000000000034','keep-unpriced@example.invalid'),
  ('00000000-0000-4000-8000-000000000035','keep-race@example.invalid');
INSERT INTO public.coach_billing_plans VALUES
  ('00000000-0000-4000-8000-000000000041',100000,1,true),
  ('00000000-0000-4000-8000-000000000042',20,1000,true),
  ('00000000-0000-4000-8000-000000000043',20,1000,true),
  ('00000000-0000-4000-8000-000000000044',100000,1000,true);
INSERT INTO public.coach_billing_members(user_id,plan_id) VALUES
  ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000041'),
  ('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000042'),
  ('00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000042'),
  ('00000000-0000-4000-8000-000000000034','00000000-0000-4000-8000-000000000043'),
  ('00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044');
INSERT INTO public.coach_provider_rates VALUES ('keep-fixture',90000,100,1000,NULL);

-- 200 reserve-then-release cycles inside one minute at one request per minute: only the
-- first is admitted, because the released hold still counts as this minute's request.
DO $$
DECLARE
  u uuid := '00000000-0000-4000-8000-000000000031';
  hold uuid; outcome text; reserved integer := 0; limited integer := 0; released integer := 0;
BEGIN
  SET LOCAL ROLE service_role;
  FOR cycle IN 1..200 LOOP
    hold := gen_random_uuid();
    outcome := public.coach_reserve_usage(hold,u,'chat','keep-fixture',500,0,1000);
    IF outcome = 'reserved' THEN reserved := reserved + 1; ELSIF outcome = 'rate' THEN limited := limited + 1; END IF;
    IF outcome <> (CASE WHEN cycle = 1 THEN 'reserved' ELSE 'rate' END) THEN
      RAISE EXCEPTION 'Reserve-then-release cycle % returned % at one request per minute', cycle, outcome;
    END IF;
    IF public.coach_release_usage(hold,u) THEN released := released + 1; END IF;
  END LOOP;
  IF (reserved, limited, released) IS DISTINCT FROM (1, 199, 1) THEN
    RAISE EXCEPTION 'Cycles ended with % reserved, % rate, % released', reserved, limited, released;
  END IF;
  RESET ROLE;
END $$;

-- Spend: a released hold frees its ceiling, the row stays, and a cost recorded afterwards counts.
DO $$
DECLARE
  a uuid := '00000000-0000-4000-8000-000000000032';
  b uuid := '00000000-0000-4000-8000-000000000033';
  r1 uuid := gen_random_uuid(); r2 uuid := gen_random_uuid(); r3 uuid := gen_random_uuid();
BEGIN
  SET LOCAL ROLE service_role;
  IF public.coach_reserve_usage(r1,a,'chat','keep-fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage(r2,b,'chat','keep-fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage(gen_random_uuid(),a,'chat','keep-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'Spend fixture did not fill the plan'; END IF;
  IF NOT public.coach_release_usage(r1,a) THEN RAISE EXCEPTION 'Unsettled hold was not released'; END IF;
  IF NOT EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = r1 AND released_at IS NOT NULL)
    THEN RAISE EXCEPTION 'Releasing removed the hold or left it unmarked'; END IF;
  IF public.coach_release_usage(r1,a) THEN RAISE EXCEPTION 'A released hold was released twice'; END IF;
  -- r1 counts 0 and r2 counts 10, so r3 fits under 20.
  IF public.coach_reserve_usage(r3,a,'chat','keep-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'A released hold still counted toward spend'; END IF;
  -- The provider did bill the released request after all: 100000 input tokens are 10 cents.
  IF public.coach_settle_usage(r1,a,100000,0,0) <> 10 THEN RAISE EXCEPTION 'Settling a released hold did not record its cost'; END IF;
  IF NOT EXISTS (SELECT FROM public.coach_usage WHERE reservation_id = r1 AND cost_usd_cents = 10)
    OR NOT EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = r1 AND released_at IS NOT NULL)
    THEN RAISE EXCEPTION 'The cost of a released hold or the record of its release is missing'; END IF;
  -- r3 settles at 1 cent: with r1's 10 and r2's 10 the plan stands at 21, over its 20.
  IF public.coach_settle_usage(r3,a,1000,0,0) <> 1 THEN RAISE EXCEPTION 'Settlement cost changed'; END IF;
  IF public.coach_release_usage(r3,a) OR public.coach_release_usage(r1,a)
    OR EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = r3 AND released_at IS NOT NULL)
    THEN RAISE EXCEPTION 'A settled hold was released'; END IF;
  RESET ROLE;
  UPDATE public.coach_usage_reservations SET created_at = created_at - interval '25 hours' WHERE id = r2;
  SET LOCAL ROLE service_role;
  -- r2 has left the window. r1 at 10 plus r3 at 1 leave no room for another 10 under 20,
  -- which is only so if the cost recorded after the release counts.
  IF public.coach_reserve_usage(gen_random_uuid(),b,'chat','keep-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'A cost recorded after a release did not count toward spend'; END IF;
  RESET ROLE;
END $$;

-- An unpriced settlement (a billable web search the hold has no rate for) returns NULL,
-- pauses the plan and marks the hold. Releasing it afterwards is refused, and a hold that
-- was released first counts at its full ceiling again.
DO $$
DECLARE
  u uuid := '00000000-0000-4000-8000-000000000034';
  plan uuid := '00000000-0000-4000-8000-000000000043';
  first uuid := gen_random_uuid(); second uuid := gen_random_uuid();
BEGIN
  SET LOCAL ROLE service_role;
  IF public.coach_reserve_usage(first,u,'chat','keep-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'Unpriced fixture could not reserve'; END IF;
  IF public.coach_settle_usage(first,u,10,10,1) IS NOT NULL THEN RAISE EXCEPTION 'An unpriceable settlement returned a cost'; END IF;
  IF public.coach_release_usage(first,u) THEN RAISE EXCEPTION 'A hold was released after its settlement could not be priced'; END IF;
  IF NOT EXISTS (SELECT FROM public.coach_usage_reservations
      WHERE id = first AND unpriced_at IS NOT NULL AND released_at IS NULL)
    THEN RAISE EXCEPTION 'The unpriced hold is gone, unmarked or marked released'; END IF;
  RESET ROLE;
  UPDATE public.coach_billing_plans SET enabled = true WHERE id = plan;
  SET LOCAL ROLE service_role;
  -- first counts 10; second is reserved and released, so a third 10 would fit under 20.
  IF public.coach_reserve_usage(second,u,'chat','keep-fixture',500,0,1000) <> 'reserved'
    OR NOT public.coach_release_usage(second,u)
    THEN RAISE EXCEPTION 'Unpriced fixture could not reserve and release a second hold'; END IF;
  IF public.coach_settle_usage(second,u,10,10,1) IS NOT NULL THEN RAISE EXCEPTION 'An unpriceable settlement returned a cost'; END IF;
  RESET ROLE;
  UPDATE public.coach_billing_plans SET enabled = true WHERE id = plan;
  SET LOCAL ROLE service_role;
  IF public.coach_reserve_usage(gen_random_uuid(),u,'chat','keep-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'A released hold with an unpriced settlement did not count at its full ceiling'; END IF;
  RESET ROLE;
END $$;

-- Age: a release is for a request refused at once. An older hold keeps its ceiling.
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate,created_at) VALUES
  ('00000000-0000-4000-8000-000000000051','00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044','chat','keep-fixture',10,100,1000,0,clock_timestamp()-interval '6 minutes'),
  ('00000000-0000-4000-8000-000000000052','00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044','chat','keep-fixture',10,100,1000,0,clock_timestamp()-interval '4 minutes');
DO $$
DECLARE u uuid := '00000000-0000-4000-8000-000000000035';
BEGIN
  SET LOCAL ROLE service_role;
  IF public.coach_release_usage('00000000-0000-4000-8000-000000000051',u)
    THEN RAISE EXCEPTION 'A hold older than five minutes was released'; END IF;
  IF NOT public.coach_release_usage('00000000-0000-4000-8000-000000000052',u)
    THEN RAISE EXCEPTION 'A four-minute-old hold was not released'; END IF;
  -- The unpriced mark can only be set on the named member's own hold.
  PERFORM public.coach_mark_unpriced_usage('00000000-0000-4000-8000-000000000051','00000000-0000-4000-8000-000000000034');
  IF EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = '00000000-0000-4000-8000-000000000051' AND unpriced_at IS NOT NULL)
    THEN RAISE EXCEPTION 'A hold was marked unpriced under another member''s id'; END IF;
  RESET ROLE;
  IF EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = '00000000-0000-4000-8000-000000000051' AND released_at IS NOT NULL)
    THEN RAISE EXCEPTION 'A refused release marked the hold'; END IF;
END $$;

-- Purge: once outside the 24-hour window a released hold with nothing recorded for it is
-- removed by the next reservation. One with a cost or an unpriced mark is a spend record
-- and stays, as does a released hold still inside the window.
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate,created_at,released_at,unpriced_at) VALUES
  ('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044','chat','keep-fixture',10,100,1000,0,clock_timestamp()-interval '25 hours',clock_timestamp()-interval '25 hours',NULL),
  ('00000000-0000-4000-8000-000000000062','00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044','chat','keep-fixture',10,100,1000,0,clock_timestamp()-interval '25 hours',clock_timestamp()-interval '25 hours',NULL),
  ('00000000-0000-4000-8000-000000000063','00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044','chat','keep-fixture',10,100,1000,0,clock_timestamp()-interval '25 hours',clock_timestamp()-interval '25 hours',clock_timestamp()-interval '25 hours'),
  ('00000000-0000-4000-8000-000000000064','00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044','chat','keep-fixture',10,100,1000,0,clock_timestamp()-interval '23 hours',clock_timestamp()-interval '23 hours',NULL),
  ('00000000-0000-4000-8000-000000000065','00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000044','chat','keep-fixture',10,100,1000,0,clock_timestamp()-interval '25 hours',NULL,NULL);
INSERT INTO public.coach_usage(user_id,day,cost_usd_cents,reservation_id,created_at) VALUES
  ('00000000-0000-4000-8000-000000000035',current_date-2,4,'00000000-0000-4000-8000-000000000062',clock_timestamp()-interval '25 hours');
DO $$
DECLARE u uuid := '00000000-0000-4000-8000-000000000035'; left_over text;
BEGIN
  SET LOCAL ROLE service_role;
  IF public.coach_reserve_usage(gen_random_uuid(),u,'chat','keep-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'Purge fixture could not reserve'; END IF;
  RESET ROLE;
  SELECT string_agg(right(id::text,2), ',' ORDER BY id) INTO left_over FROM public.coach_usage_reservations
    WHERE id::text LIKE '00000000-0000-4000-8000-00000000006_';
  IF left_over IS DISTINCT FROM '62,63,64,65' THEN
    RAISE EXCEPTION 'After a reservation the old holds left are %, expected 62,63,64,65', left_over; END IF;
  IF NOT EXISTS (SELECT FROM public.coach_usage WHERE reservation_id = '00000000-0000-4000-8000-000000000062' AND cost_usd_cents = 4)
    THEN RAISE EXCEPTION 'The purge removed the cost of a released hold'; END IF;
END $$;

DO $$
BEGIN
  IF has_function_privilege('anon','public.coach_mark_unpriced_usage(uuid,uuid)','execute')
    OR has_function_privilege('authenticated','public.coach_mark_unpriced_usage(uuid,uuid)','execute')
    OR has_function_privilege('public','public.coach_mark_unpriced_usage(uuid,uuid)','execute')
    OR NOT has_function_privilege('service_role','public.coach_mark_unpriced_usage(uuid,uuid)','execute')
    THEN RAISE EXCEPTION 'coach_mark_unpriced_usage must be callable only by service_role'; END IF;
  -- The marks are written by definer functions; no client role may edit or remove a hold.
  IF has_table_privilege('service_role','public.coach_usage_reservations','update,delete,truncate')
    OR has_any_column_privilege('service_role','public.coach_usage_reservations','update')
    OR has_table_privilege('authenticated','public.coach_usage_reservations','select,insert,update,delete')
    THEN RAISE EXCEPTION 'A client role can edit or remove holds directly'; END IF;
END $$;
SQL

# Release racing settle on one hold, in overlapping transactions. Whichever commits first,
# the hold stays and the settled cost is recorded: a release never drops a cost.
race_round() {
  local label=$1 settle_delay=$2 release_delay=$3 hold_open=$4 hold=$5
  local user=00000000-0000-4000-8000-000000000035
  psql_test -v hold="$hold" -v user="$user" >"$work_dir/settle.$label" 2>"$work_dir/settle.$label.err" <<SQL &
BEGIN; SET LOCAL ROLE service_role;
SELECT pg_sleep($settle_delay);
SELECT public.coach_settle_usage(:'hold', :'user', 1000, 0, 0);
SELECT pg_sleep($hold_open);
COMMIT;
SQL
  local settle_pid=$!
  psql_test -v hold="$hold" -v user="$user" >"$work_dir/release.$label" 2>"$work_dir/release.$label.err" <<SQL &
BEGIN; SET LOCAL ROLE service_role;
SELECT pg_sleep($release_delay);
SELECT public.coach_release_usage(:'hold', :'user');
SELECT pg_sleep($hold_open);
COMMIT;
SQL
  local release_pid=$!
  wait "$settle_pid" || true
  wait "$release_pid" || true
  local settled released state
  settled=$(sed '/^$/d' "$work_dir/settle.$label" | head -1)
  released=$(sed '/^$/d' "$work_dir/release.$label" | head -1)
  state=$(psql_test -c "SELECT count(*) || ' ' || coalesce(max(u.cost_usd_cents)::text,'none')
    FROM public.coach_usage_reservations h LEFT JOIN public.coach_usage u ON u.reservation_id = h.id WHERE h.id='$hold'")
  if [[ "$settled" == 1 && "$state" == "1 1" && ( "$released" == t || "$released" == f ) ]]; then return 0; fi
  echo "Release/settle race '$label' dropped a cost or a hold: settle='$settled' release='$released' holds-and-cost='$state'" >&2
  cat "$work_dir/settle.$label.err" "$work_dir/release.$label.err" >&2
  return 1
}
for label in settle-first release-first together-1 together-2 together-3 together-4; do
  hold=$(psql_test -c 'SELECT gen_random_uuid()')
  psql_test -v hold="$hold" >/dev/null <<'SQL'
SET ROLE service_role;
SELECT public.coach_reserve_usage(:'hold','00000000-0000-4000-8000-000000000035','chat','keep-fixture',500,0,1000);
SQL
  case $label in
    settle-first) race_round "$label" 0 0.2 0.5 "$hold" ;;
    release-first) race_round "$label" 0.2 0 0.5 "$hold" ;;
    *) race_round "$label" 0 0 0.1 "$hold" ;;
  esac
done

echo "Released Coach holds keep their record, their rate count and any cost."
