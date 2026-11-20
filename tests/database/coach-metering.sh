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
echo "Coach metering and concurrent shared-plan checks passed."
