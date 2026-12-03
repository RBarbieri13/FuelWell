#!/usr/bin/env bash
# Run against the disposable, migrated CI fixture. Values are synthetic.
set -euo pipefail
: "${PGDATABASE:?Set PGDATABASE to the disposable test database}"
if [[ "$PGDATABASE" != fuelwell_test || "$PGHOST" != 127.0.0.1 ]]; then
  echo "This fixture requires the local fuelwell_test database." >&2
  exit 1
fi
work_dir=$(mktemp -d)
trap 'rm -rf -- "$work_dir"' EXIT
psql_test() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
psql_test <<'SQL'
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000011','usage-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000012','usage-b@example.invalid'),
  ('00000000-0000-4000-8000-000000000013','no-paid-plan@example.invalid');
INSERT INTO public.coach_billing_plans VALUES ('00000000-0000-4000-8000-000000000020',10,3,true);
INSERT INTO public.coach_billing_members(user_id,plan_id)
SELECT id,'00000000-0000-4000-8000-000000000020' FROM auth.users
WHERE email IN ('usage-a@example.invalid','usage-b@example.invalid');
INSERT INTO public.coach_provider_rates VALUES ('fixture',90000,100,1000,NULL);
DO $$
BEGIN
  BEGIN
    INSERT INTO public.coach_provider_rates VALUES ('bad',100,'NaN',1000,NULL);
    RAISE EXCEPTION 'Nonfinite tariff accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF EXISTS (
    SELECT FROM unnest(ARRAY['anon','authenticated']) r
    CROSS JOIN unnest(ARRAY['coach_usage','coach_audit','coach_usage_reservations',
      'coach_provider_rates','coach_billing_members','coach_billing_plans']) t
    WHERE has_table_privilege(r,t,'insert,update,delete,truncate')
  ) OR has_function_privilege('authenticated','public.coach_reserve_usage(uuid,uuid,text,text,integer,integer,integer)','execute')
    OR has_function_privilege('anon','public.coach_settle_usage(uuid,uuid,integer,integer,integer)','execute')
    OR has_table_privilege('service_role','public.coach_audit','update,delete,truncate')
    THEN RAISE EXCEPTION 'Untrusted write access or mutable audit log'; END IF;
END $$;
SQL

# Both sessions use the same nearly exhausted plan and overlapping transactions.
for member in 11 12; do
  psql_test -v member="00000000-0000-4000-8000-0000000000$member" >"$work_dir/$member" <<'SQL' &
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.coach_reserve_usage(gen_random_uuid(), :'member', 'photo','fixture',500,0,10);
SELECT pg_sleep(0.2);
COMMIT;
SQL
  if [[ "$member" == 11 ]]; then first_pid=$!; else second_pid=$!; fi
done
wait "$first_pid"
wait "$second_pid"
results=$(cat "$work_dir/11" "$work_dir/12" | sed '/^$/d' | sort)
[[ "$results" == $'budget\nreserved' ]] || { echo "Unexpected concurrent results: $results" >&2; exit 1; }

psql_test <<'SQL'
SET ROLE service_role;
DO $$
DECLARE
  hold public.coach_usage_reservations%ROWTYPE;
  outsider uuid := '00000000-0000-4000-8000-000000000013';
BEGIN
  SELECT * INTO STRICT hold FROM public.coach_usage_reservations WHERE model='fixture';
  IF public.coach_check_photo_network(outsider,repeat('a',64)) <> 'ineligible'
    OR public.coach_check_photo_network(hold.user_id,repeat('a',64)) <> 'allowed'
    OR public.coach_check_photo_network(hold.user_id,repeat('a',64)) <> 'allowed'
    OR public.coach_check_photo_network(hold.user_id,repeat('a',64)) <> 'allowed'
    OR public.coach_check_photo_network(hold.user_id,repeat('a',64)) <> 'rate'
    THEN RAISE EXCEPTION 'Photo network quota failed'; END IF;
  IF public.coach_reserve_usage(gen_random_uuid(),outsider,'chat','fixture',100,0,10) <> 'ineligible'
    OR public.coach_reserve_usage(gen_random_uuid(),hold.user_id,'chat','unknown',100,0,10) <> 'unavailable'
    OR public.coach_reserve_usage(gen_random_uuid(),hold.user_id,'chat','fixture',100,1,10) <> 'unavailable'
    THEN RAISE EXCEPTION 'Unapproved inference permitted'; END IF;
  BEGIN
    PERFORM public.coach_settle_usage(hold.id,outsider,1000,0,0);
    RAISE EXCEPTION 'Wrong owner accepted';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  IF public.coach_settle_usage(hold.id,hold.user_id,1000,0,0) <> 1
    OR public.coach_settle_usage(hold.id,hold.user_id,1000,0,0) <> 1
    THEN RAISE EXCEPTION 'Settlement returned unexpected costs'; END IF;
  IF (SELECT count(*) FROM public.coach_usage WHERE reservation_id=hold.id) <> 1
    THEN RAISE EXCEPTION 'Settlement was not idempotent'; END IF;
  IF public.coach_reserve_usage(gen_random_uuid(),hold.user_id,'chat','fixture',500,0,10) <> 'budget'
    THEN RAISE EXCEPTION 'Ledger did not include the settled charge'; END IF;
END $$;
RESET ROLE;
UPDATE public.coach_usage_reservations SET created_at=now()-interval '25 hours' WHERE model='fixture';
UPDATE public.coach_billing_plans SET rolling_limit_cents=1000, member_requests_per_minute=1
  WHERE id='00000000-0000-4000-8000-000000000020';
SET ROLE service_role;
DO $$
DECLARE
  account uuid := '00000000-0000-4000-8000-000000000011';
  other_account uuid := '00000000-0000-4000-8000-000000000012';
  hold uuid := gen_random_uuid();
BEGIN
  IF public.coach_reserve_usage(hold,account,'chat','fixture',500,0,10) <> 'reserved'
    OR public.coach_reserve_usage(gen_random_uuid(),account,'photo','fixture',500,0,10) <> 'budget'
    OR public.coach_reserve_usage(gen_random_uuid(),account,'preflight','fixture',500,0,1000) <> 'rate'
    THEN RAISE EXCEPTION 'Window, uncertain hold, or per-member throttle incorrect'; END IF;
  IF public.coach_settle_usage(hold,account,200000,0,0) <> 20
    OR public.coach_reserve_usage(gen_random_uuid(),other_account,'photo','fixture',500,0,1000) <> 'ineligible'
    THEN RAISE EXCEPTION 'Tariff overage was not charged and paused'; END IF;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
  IF EXISTS(SELECT FROM public.coach_usage) THEN RAISE EXCEPTION 'Anonymous ledger read'; END IF;
END $$;
SQL
# Release of a hold the application knows never reached the provider, and malformed
# usage. A separate plan keeps these cases independent of the throttling above.
psql_test <<'SQL'
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000014','release-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000015','release-b@example.invalid');
INSERT INTO public.coach_billing_plans VALUES ('00000000-0000-4000-8000-000000000021',20,100,true);
INSERT INTO public.coach_billing_members(user_id,plan_id) VALUES
  ('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000021'),
  ('00000000-0000-4000-8000-000000000015','00000000-0000-4000-8000-000000000021');
DO $$
BEGIN
  IF has_function_privilege('anon','public.coach_release_usage(uuid,uuid)','execute')
    OR has_function_privilege('authenticated','public.coach_release_usage(uuid,uuid)','execute')
    OR has_function_privilege('public','public.coach_release_usage(uuid,uuid)','execute')
    OR NOT has_function_privilege('service_role','public.coach_release_usage(uuid,uuid)','execute')
    THEN RAISE EXCEPTION 'coach_release_usage must be callable only by service_role'; END IF;
  -- Releasing goes through the function; no role gains a direct delete on holds.
  IF has_table_privilege('service_role','public.coach_usage_reservations','delete')
    THEN RAISE EXCEPTION 'service_role can delete holds directly'; END IF;
END $$;
DO $$
DECLARE
  a uuid := '00000000-0000-4000-8000-000000000014';
  b uuid := '00000000-0000-4000-8000-000000000015';
  r1 uuid := gen_random_uuid(); r2 uuid := gen_random_uuid(); r4 uuid := gen_random_uuid();
BEGIN
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.coach_release_usage(r1,a); RAISE EXCEPTION 'authenticated released a hold';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN PERFORM public.coach_release_usage(r1,a); RAISE EXCEPTION 'anon released a hold';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  SET LOCAL ROLE service_role;
  -- Each ceiling is 10 cents and the plan allows 20, so two holds fill it.
  IF public.coach_reserve_usage(r1,a,'chat','fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage(r2,b,'chat','fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage(gen_random_uuid(),a,'chat','fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'Release fixture did not fill the plan'; END IF;
  IF NOT public.coach_release_usage(r1,a) THEN RAISE EXCEPTION 'Unsettled hold was not released'; END IF;
  IF public.coach_reserve_usage(r4,a,'chat','fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'Release did not free the budget'; END IF;
  IF public.coach_release_usage(r1,a) THEN RAISE EXCEPTION 'A released hold was released twice'; END IF;
  -- Another member of the plan cannot release this member's hold.
  IF public.coach_release_usage(r2,a) OR NOT EXISTS (SELECT FROM public.coach_usage_reservations WHERE id=r2)
    THEN RAISE EXCEPTION 'Another user released a hold'; END IF;
  -- A settled hold keeps both rows and its cost.
  IF public.coach_settle_usage(r4,a,1000,0,0) <> 1 THEN RAISE EXCEPTION 'Settlement cost changed'; END IF;
  IF public.coach_release_usage(r4,a)
    OR NOT EXISTS (SELECT FROM public.coach_usage_reservations WHERE id=r4)
    OR NOT EXISTS (SELECT FROM public.coach_usage WHERE reservation_id=r4)
    THEN RAISE EXCEPTION 'A settled hold was released'; END IF;
  IF public.coach_release_usage(gen_random_uuid(),a) THEN RAISE EXCEPTION 'Unknown hold reported released'; END IF;
  RESET ROLE;
END $$;
SQL

# Release racing settle on one hold; each run holds one transaction open to force the
# overlap. Since 20261203110000 a release keeps the hold, so the settlement always finds
# it: the only legal result is one hold with its settled cost, whether or not the release
# was accepted first.
race_round() {
  local label=$1 settle_delay=$2 release_delay=$3 hold_open=$4 hold=$5
  local user=00000000-0000-4000-8000-000000000014
  psql_test -v hold="$hold" -v user="$user" >"$work_dir/settle.$label" 2>/dev/null <<SQL &
BEGIN; SET LOCAL ROLE service_role;
SELECT pg_sleep($settle_delay);
SELECT public.coach_settle_usage(:'hold', :'user', 1000, 0, 0);
SELECT pg_sleep($hold_open);
COMMIT;
SQL
  local settle_pid=$!
  psql_test -v hold="$hold" -v user="$user" >"$work_dir/release.$label" 2>/dev/null <<SQL &
BEGIN; SET LOCAL ROLE service_role;
SELECT pg_sleep($release_delay);
SELECT public.coach_release_usage(:'hold', :'user');
SELECT pg_sleep($hold_open);
COMMIT;
SQL
  local release_pid=$!
  wait "$settle_pid" || true
  wait "$release_pid" || true
  local settled released
  settled=$(sed '/^$/d' "$work_dir/settle.$label" | head -1)
  released=$(sed '/^$/d' "$work_dir/release.$label" | head -1)
  local usage_rows hold_rows
  usage_rows=$(psql_test -c "SELECT count(*) FROM public.coach_usage WHERE reservation_id='$hold'")
  hold_rows=$(psql_test -c "SELECT count(*) FROM public.coach_usage_reservations WHERE id='$hold'")
  if [[ -n "$settled" && ( "$released" == f || "$released" == t ) && "$usage_rows" == 1 && "$hold_rows" == 1 ]]; then return 0; fi
  echo "Release/settle race '$label' ended in an illegal state: settle='$settled' release='$released' usage=$usage_rows hold=$hold_rows" >&2
  return 1
}
psql_test -c "UPDATE public.coach_billing_plans SET rolling_limit_cents=1000 WHERE id='00000000-0000-4000-8000-000000000021'"
for label in settle-first release-first together-1 together-2; do
  hold=$(psql_test -c 'SELECT gen_random_uuid()')
  psql_test -v hold="$hold" <<'SQL'
SET ROLE service_role;
SELECT public.coach_reserve_usage(:'hold','00000000-0000-4000-8000-000000000014','chat','fixture',500,0,1000);
SQL
  case $label in
    settle-first) race_round "$label" 0 0.2 0.5 "$hold" ;;
    release-first) race_round "$label" 0.2 0 0.5 "$hold" ;;
    *) race_round "$label" 0 0 0.1 "$hold" ;;
  esac
done

# Negative counts, cost and tokens never reach the ledger.
psql_test <<'SQL'
DO $$
DECLARE
  u uuid := '00000000-0000-4000-8000-000000000014';
  hold uuid := gen_random_uuid();
BEGIN
  SET LOCAL ROLE service_role;
  BEGIN INSERT INTO public.coach_usage(user_id,cost_usd_cents) VALUES (u,-1); RAISE EXCEPTION 'negative cost accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO public.coach_usage(user_id,input_tokens) VALUES (u,-1); RAISE EXCEPTION 'negative input accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO public.coach_usage(user_id,output_tokens) VALUES (u,-1); RAISE EXCEPTION 'negative output accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO public.coach_usage(user_id,web_search_requests) VALUES (u,-1); RAISE EXCEPTION 'negative searches accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF public.coach_reserve_usage(hold,u,'chat','fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'Negative-count fixture could not reserve'; END IF;
  BEGIN PERFORM public.coach_settle_usage(hold,u,-1,0,0); RAISE EXCEPTION 'negative input settled';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Invalid usage' THEN RAISE; END IF; END;
  BEGIN PERFORM public.coach_settle_usage(hold,u,0,-1,0); RAISE EXCEPTION 'negative output settled';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Invalid usage' THEN RAISE; END IF; END;
  BEGIN PERFORM public.coach_settle_usage(hold,u,0,0,-1); RAISE EXCEPTION 'negative searches settled';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Invalid usage' THEN RAISE; END IF; END;
  IF EXISTS (SELECT FROM public.coach_usage WHERE reservation_id = hold)
    THEN RAISE EXCEPTION 'A rejected settlement left a usage row'; END IF;
  RESET ROLE;
END $$;
SQL

echo "Coach metering and concurrent shared-plan checks passed."
