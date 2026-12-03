-- Spend records that outlive a deleted account carry no user id and matter only while they
-- are inside the rolling 24-hour window. Nothing is scheduled to remove them afterwards, so
-- the next reservation removes them, a bounded batch at a time. Records inside the window
-- keep counting against the plan, and records that still belong to a user are never removed.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000f1','purge-1@example.invalid'),
  ('00000000-0000-4000-8000-0000000000f2','purge-2@example.invalid');
-- Each ceiling is 10 cents; plan f8 allows two holds.
INSERT INTO public.coach_billing_plans VALUES
  ('00000000-0000-4000-8000-0000000000f8',25,60,true),
  ('00000000-0000-4000-8000-0000000000f9',1000,60,true);
INSERT INTO public.coach_billing_members(user_id,plan_id) VALUES
  ('00000000-0000-4000-8000-0000000000f1','00000000-0000-4000-8000-0000000000f8'),
  ('00000000-0000-4000-8000-0000000000f2','00000000-0000-4000-8000-0000000000f9');
INSERT INTO public.coach_provider_rates VALUES ('purge-fixture',90000,100,1000,NULL);

-- Left by deleted members of plan f8: one hold inside the window, settled and unsettled holds
-- outside it, and usage rows from before metering (no hold) on both sides of the window.
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate,created_at) VALUES
  ('00000000-0000-4000-8000-00000000f101',NULL,'00000000-0000-4000-8000-0000000000f8','chat','purge-fixture',10,100,1000,0,clock_timestamp()-interval '23 hours 50 minutes'),
  ('00000000-0000-4000-8000-00000000f102',NULL,'00000000-0000-4000-8000-0000000000f8','chat','purge-fixture',10,100,1000,0,clock_timestamp()-interval '24 hours 10 minutes'),
  ('00000000-0000-4000-8000-00000000f103',NULL,'00000000-0000-4000-8000-0000000000f8','chat','purge-fixture',10,100,1000,0,clock_timestamp()-interval '3 days');
INSERT INTO public.coach_usage(id,user_id,day,cost_usd_cents,reservation_id,created_at) VALUES
  ('00000000-0000-4000-8000-00000000f201',NULL,current_date-3,6,'00000000-0000-4000-8000-00000000f103',clock_timestamp()-interval '3 days');
INSERT INTO public.coach_usage(id,user_id,day,cost_usd_cents,created_at) VALUES
  ('00000000-0000-4000-8000-00000000f202',NULL,current_date-3,7,clock_timestamp()-interval '3 days'),
  ('00000000-0000-4000-8000-00000000f203',NULL,current_date-3,7,NULL),
  ('00000000-0000-4000-8000-00000000f204',NULL,current_date,7,clock_timestamp()-interval '1 hour');
-- Still owned by a current member: outside the window, and must stay.
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate,created_at) VALUES
  ('00000000-0000-4000-8000-00000000f104','00000000-0000-4000-8000-0000000000f2','00000000-0000-4000-8000-0000000000f9','chat','purge-fixture',10,100,1000,0,clock_timestamp()-interval '3 days');
INSERT INTO public.coach_usage(id,user_id,day,cost_usd_cents,reservation_id,created_at) VALUES
  ('00000000-0000-4000-8000-00000000f205','00000000-0000-4000-8000-0000000000f2',current_date-3,6,'00000000-0000-4000-8000-00000000f104',clock_timestamp()-interval '3 days');
INSERT INTO public.coach_usage(id,user_id,day,cost_usd_cents,created_at) VALUES
  ('00000000-0000-4000-8000-00000000f206','00000000-0000-4000-8000-0000000000f2',current_date-3,7,clock_timestamp()-interval '3 days');
-- More stale detached holds than one reservation removes.
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate,created_at)
  SELECT gen_random_uuid(),NULL,'00000000-0000-4000-8000-0000000000f8','chat','purge-fixture',10,100,1000,0,clock_timestamp()-interval '2 days'-n*interval '1 second'
    FROM generate_series(1,60) n;
CREATE TEMP TABLE stale_before AS SELECT
  (SELECT count(*) FROM public.coach_usage_reservations WHERE user_id IS NULL AND created_at < clock_timestamp()-interval '24 hours') AS holds;
GRANT SELECT ON stale_before TO service_role;

DO $$
BEGIN
  IF has_function_privilege('anon','public.coach_purge_detached_usage()','execute')
    OR has_function_privilege('authenticated','public.coach_purge_detached_usage()','execute')
    OR has_function_privilege('public','public.coach_purge_detached_usage()','execute')
    OR NOT has_function_privilege('service_role','public.coach_purge_detached_usage()','execute')
    OR has_table_privilege('service_role','public.coach_usage_reservations','delete')
    OR has_table_privilege('service_role','public.coach_usage','delete')
    THEN RAISE EXCEPTION 'Purge privileges are wider than the reservation path needs'; END IF;
END $$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  remaining bigint; calls integer := 1;
BEGIN
  -- Plan f8: the in-window detached hold (10) plus this one (10) fit under 25.
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000f1','chat','purge-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'First reservation was refused'; END IF;
  SELECT count(*) INTO remaining FROM public.coach_usage_reservations
    WHERE user_id IS NULL AND created_at < clock_timestamp()-interval '24 hours';
  IF remaining <> (SELECT holds FROM stale_before) - 50 THEN
    RAISE EXCEPTION 'One reservation removed % stale detached holds, expected a batch of 50', (SELECT holds FROM stale_before) - remaining; END IF;
  -- The detached hold inside the window still counts: a third 10-cent hold would pass 25.
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000f1','chat','purge-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'A detached hold inside the window stopped counting against the plan'; END IF;
  -- A refused reservation purges too; the rest goes within a bounded number of further calls.
  LOOP
    calls := calls + 1;
    SELECT count(*) INTO remaining FROM public.coach_usage_reservations
      WHERE user_id IS NULL AND created_at < clock_timestamp()-interval '24 hours';
    EXIT WHEN remaining = 0;
    IF calls > 1 + ceil((SELECT holds FROM stale_before) / 50.0) THEN RAISE EXCEPTION 'Stale detached holds remain after % reservations', calls; END IF;
    PERFORM public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000f1','chat','purge-fixture',500,0,1000);
  END LOOP;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF EXISTS (SELECT FROM public.coach_usage_reservations WHERE id IN
      ('00000000-0000-4000-8000-00000000f102','00000000-0000-4000-8000-00000000f103'))
    OR EXISTS (SELECT FROM public.coach_usage WHERE id IN ('00000000-0000-4000-8000-00000000f201',
      '00000000-0000-4000-8000-00000000f202','00000000-0000-4000-8000-00000000f203'))
    THEN RAISE EXCEPTION 'A detached spend record outside the window survived the next reservations'; END IF;
  IF NOT EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = '00000000-0000-4000-8000-00000000f101')
    OR NOT EXISTS (SELECT FROM public.coach_usage WHERE id = '00000000-0000-4000-8000-00000000f204')
    THEN RAISE EXCEPTION 'A detached spend record inside the window was removed'; END IF;
  IF NOT EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = '00000000-0000-4000-8000-00000000f104')
    OR (SELECT count(*) FROM public.coach_usage WHERE id IN
      ('00000000-0000-4000-8000-00000000f205','00000000-0000-4000-8000-00000000f206')) <> 2
    THEN RAISE EXCEPTION 'A spend record that still belongs to a user was removed'; END IF;
END $$;

-- The purge is housekeeping. When it fails it warns, the reservation still goes through,
-- and the row waits for a later call.
CREATE FUNCTION pg_temp.refuse_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'purge fixture: delete refused'; END $$;
CREATE TRIGGER refuse_delete BEFORE DELETE ON public.coach_usage_reservations FOR EACH ROW EXECUTE FUNCTION pg_temp.refuse_delete();
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate,created_at) VALUES
  ('00000000-0000-4000-8000-00000000f105',NULL,'00000000-0000-4000-8000-0000000000f8','chat','purge-fixture',10,100,1000,0,clock_timestamp()-interval '3 days');
SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000f2','chat','purge-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'A failing purge stopped a reservation'; END IF;
  IF NOT EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = '00000000-0000-4000-8000-00000000f105')
    THEN RAISE EXCEPTION 'The purge was not made to fail, so its failure path was not exercised'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
