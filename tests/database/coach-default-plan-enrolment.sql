-- A new account is enrolled only where a plan is marked as the default, and an enrolled
-- account can reserve paid Coach usage without anyone provisioning it by hand.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000f1','enrol-before@example.invalid');
INSERT INTO public.coach_billing_plans VALUES
  ('00000000-0000-4000-8000-0000000000f0',25,60,true,true);
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000f2','enrol-after@example.invalid');
INSERT INTO public.coach_provider_rates VALUES ('enrolment-fixture',90000,100,1000,NULL);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.coach_billing_members
      WHERE user_id = '00000000-0000-4000-8000-0000000000f1')
    THEN RAISE EXCEPTION 'An account was enrolled while no plan was marked as the default'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.coach_billing_members
      WHERE user_id = '00000000-0000-4000-8000-0000000000f2'
        AND plan_id = '00000000-0000-4000-8000-0000000000f0')
    THEN RAISE EXCEPTION 'A new account did not join the default plan'; END IF;
  BEGIN
    INSERT INTO public.coach_billing_plans VALUES
      ('00000000-0000-4000-8000-0000000000f3',25,60,true,true);
    RAISE EXCEPTION 'A second default plan was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $$;

SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000f1','chat','enrolment-fixture',500,0,1000) <> 'ineligible'
    THEN RAISE EXCEPTION 'An account outside every plan was not refused'; END IF;
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000f2','chat','enrolment-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'An enrolled new account could not reserve Coach usage'; END IF;
END $$;
RESET ROLE;

-- Clearing the mark stops enrolment and leaves existing members where they are.
UPDATE public.coach_billing_plans SET enrols_new_accounts = false
  WHERE id = '00000000-0000-4000-8000-0000000000f0';
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000f4','enrol-cleared@example.invalid');
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.coach_billing_members
      WHERE user_id = '00000000-0000-4000-8000-0000000000f4')
    THEN RAISE EXCEPTION 'An account was enrolled after the default mark was cleared'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.coach_billing_members
      WHERE user_id = '00000000-0000-4000-8000-0000000000f2')
    THEN RAISE EXCEPTION 'Clearing the default mark removed an existing member'; END IF;
END $$;
ROLLBACK;
