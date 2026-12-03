#!/usr/bin/env bash
# Run against the disposable, migrated CI fixture. Values are synthetic.
# Racing reservations, ledger immutability, retried holds and release-probe constraints.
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
INSERT INTO auth.users (id,email) VALUES
  ('00000000-0000-4000-8000-0000000000a1','guard-1@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a2','guard-2@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a3','guard-3@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a4','guard-4@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a5','guard-5@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a6','guard-6@example.invalid');
INSERT INTO public.coach_billing_plans VALUES ('00000000-0000-4000-8000-0000000000b0',25,60,true);
INSERT INTO public.coach_billing_members(user_id,plan_id)
  SELECT id,'00000000-0000-4000-8000-0000000000b0' FROM auth.users WHERE email LIKE 'guard-_@example.invalid';
INSERT INTO public.coach_provider_rates VALUES ('ledger-fixture',90000,100,1000,NULL);
SQL

# Each ceiling is 10 cents and the plan allows 25, so exactly two of six racing members reserve.
for i in 1 2 3 4 5 6; do
  psql_test -v member="00000000-0000-4000-8000-0000000000a$i" >"$work_dir/$i" <<'SQL' &
BEGIN; SET LOCAL ROLE service_role;
SELECT public.coach_reserve_usage(gen_random_uuid(), :'member', 'chat','ledger-fixture',500,0,1000);
SELECT pg_sleep(0.3);
COMMIT;
SQL
done
wait
results=$(cat "$work_dir"/[1-6] | sed '/^$/d' | sort | uniq -c | tr -s ' ' | sed 's/^ //' | tr '\n' ';')
[[ "$results" == "4 budget;2 reserved;" ]] || { echo "Unexpected racing results: $results" >&2; exit 1; }

psql_test <<'SQL'
DO $$
DECLARE u uuid := '00000000-0000-4000-8000-0000000000a1'; n int;
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u)::text, true);
  BEGIN INSERT INTO public.coach_usage(user_id,cost_usd_cents) VALUES (u,0); RAISE EXCEPTION 'authenticated insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.coach_usage SET cost_usd_cents=0; RAISE EXCEPTION 'authenticated update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.coach_usage; RAISE EXCEPTION 'authenticated delete allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.coach_settle_usage(gen_random_uuid(),u,1,1,1); RAISE EXCEPTION 'authenticated settle allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.coach_reserve_usage(gen_random_uuid(),u,'chat','ledger-fixture',1,0,1); RAISE EXCEPTION 'authenticated reserve allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate)
    VALUES (gen_random_uuid(),u,'00000000-0000-4000-8000-0000000000b0','chat','ledger-fixture',1,1,1,0);
    RAISE EXCEPTION 'authenticated hold insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.coach_usage_reservations; RAISE EXCEPTION 'authenticated hold delete allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  SELECT count(*) INTO n FROM public.coach_usage WHERE user_id <> u;
  IF n <> 0 THEN RAISE EXCEPTION 'cross-user ledger read'; END IF;
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN INSERT INTO public.coach_usage(user_id,cost_usd_cents) VALUES (u,0); RAISE EXCEPTION 'anon insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
END $$;
UPDATE public.coach_billing_plans SET rolling_limit_cents=100000 WHERE id='00000000-0000-4000-8000-0000000000b0';
DO $$
DECLARE u uuid := '00000000-0000-4000-8000-0000000000a1'; h uuid; c int;
BEGIN
  SET LOCAL ROLE service_role;
  INSERT INTO public.coach_usage(user_id,cost_usd_cents) VALUES (u,0);
  BEGIN UPDATE public.coach_usage SET cost_usd_cents=0; RAISE EXCEPTION 'service update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.coach_usage; RAISE EXCEPTION 'service delete allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN TRUNCATE public.coach_usage; RAISE EXCEPTION 'service truncate allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.coach_usage_reservations SET reserved_cents=1; RAISE EXCEPTION 'service hold update allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.coach_usage_reservations; RAISE EXCEPTION 'service hold delete allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  SELECT id, user_id INTO h, u FROM public.coach_usage_reservations WHERE model='ledger-fixture' LIMIT 1;
  IF h IS NULL THEN RAISE EXCEPTION 'racing fixture left no hold'; END IF;
  -- A retried request that reuses a hold id cannot create a second reservation.
  BEGIN PERFORM public.coach_reserve_usage(h,u,'chat','ledger-fixture',1,0,1000); RAISE EXCEPTION 'duplicate hold accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  PERFORM public.coach_settle_usage(h,u,1000,10,0);
  PERFORM public.coach_settle_usage(h,u,1000,10,0);
  SELECT count(*) INTO c FROM public.coach_usage WHERE reservation_id=h;
  IF c <> 1 THEN RAISE EXCEPTION 'Settling twice charged twice'; END IF;
  BEGIN PERFORM public.coach_settle_usage(h,u,1,1,0); RAISE EXCEPTION 'conflicting settlement accepted';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Conflicting usage settlement' THEN RAISE; END IF; END;
  RESET ROLE;
END $$;
SQL

# Release evidence is accepted only in its valid combinations and cannot be edited afterwards.
psql_test <<'SQL'
BEGIN;
DO $$ BEGIN
  SET LOCAL ROLE service_role;
  BEGIN INSERT INTO public.release_probe_observations(deployment,provider,database_ok,provider_ok) VALUES ('guard','anthropic',false,true);
    RAISE EXCEPTION 'provider pass without database pass accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO public.release_probe_observations(deployment,provider,database_ok,provider_ok,workflow_at) VALUES ('guard','anthropic',true,false,now());
    RAISE EXCEPTION 'workflow without provider pass accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO public.release_probe_observations(deployment,provider,database_ok) VALUES ('guard','other',true);
    RAISE EXCEPTION 'unknown provider accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO public.release_probe_observations(deployment,provider,database_ok,provider_ok) VALUES ('guard','anthropic',true,true);
  BEGIN UPDATE public.release_probe_observations SET checked_at=now()+interval '1 day';
    RAISE EXCEPTION 'checked_at is editable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.release_probe_observations SET provider_ok=true,database_ok=true;
    RAISE EXCEPTION 'results are editable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.release_probe_observations; RAISE EXCEPTION 'evidence deletable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM count(*) FROM public.release_probe_observations; RAISE EXCEPTION 'authenticated can read evidence';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
END $$;
ROLLBACK;
SQL
echo "Coach ledger guards passed."
