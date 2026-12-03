-- Spend already incurred by a plan keeps counting after one of its members deletes their
-- account, so deleting an account cannot be used to free the shared allowance.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000c1','retain-1@example.invalid'),
  ('00000000-0000-4000-8000-0000000000c2','retain-2@example.invalid'),
  ('00000000-0000-4000-8000-0000000000c3','retain-3@example.invalid'),
  ('00000000-0000-4000-8000-0000000000c4','retain-4@example.invalid'),
  ('00000000-0000-4000-8000-0000000000c5','retain-5@example.invalid');
-- Each ceiling is 10 cents. Plan d0 holds two; plan d1 allows one hold plus its settled cost.
INSERT INTO public.coach_billing_plans VALUES
  ('00000000-0000-4000-8000-0000000000d0',25,60,true),
  ('00000000-0000-4000-8000-0000000000d1',15,60,true);
INSERT INTO public.coach_billing_members(user_id,plan_id) VALUES
  ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000d0'),
  ('00000000-0000-4000-8000-0000000000c2','00000000-0000-4000-8000-0000000000d0'),
  ('00000000-0000-4000-8000-0000000000c3','00000000-0000-4000-8000-0000000000d0'),
  ('00000000-0000-4000-8000-0000000000c4','00000000-0000-4000-8000-0000000000d1'),
  ('00000000-0000-4000-8000-0000000000c5','00000000-0000-4000-8000-0000000000d1');
INSERT INTO public.coach_provider_rates VALUES ('deletion-fixture',90000,100,1000,NULL);

SET LOCAL ROLE service_role;
DO $$
DECLARE hold uuid := gen_random_uuid();
BEGIN
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000c1','chat','deletion-fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000c2','chat','deletion-fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000c3','chat','deletion-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'Unsettled fixture did not fill plan d0'; END IF;
  IF public.coach_reserve_usage(hold,'00000000-0000-4000-8000-0000000000c4','chat','deletion-fixture',500,0,1000) <> 'reserved'
    OR public.coach_settle_usage(hold,'00000000-0000-4000-8000-0000000000c4',100000,0,0) <> 10
    OR public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000c5','chat','deletion-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'Settled fixture did not fill plan d1'; END IF;
END $$;
RESET ROLE;

-- Records already outside the 24-hour window affect no allowance and must not outlive the account.
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate,created_at)
  VALUES ('00000000-0000-4000-8000-0000000000e1','00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000d0',
    'chat','deletion-fixture',10,100,1000,0,now()-interval '25 hours');
INSERT INTO public.coach_usage(user_id,day,cost_usd_cents,reservation_id,created_at) VALUES
  ('00000000-0000-4000-8000-0000000000c1',current_date-2,5,'00000000-0000-4000-8000-0000000000e1',now()-interval '25 hours');
INSERT INTO public.coach_usage(user_id,day,cost_usd_cents,created_at) VALUES
  ('00000000-0000-4000-8000-0000000000c1',current_date-2,7,now()-interval '25 hours');
INSERT INTO public.account_delete_confirmation_uses(nonce_hash,user_id,expires_at) VALUES
  ('retain-1','00000000-0000-4000-8000-0000000000c1',now()+interval '5 minutes'),
  ('retain-4','00000000-0000-4000-8000-0000000000c4',now()+interval '5 minutes');
SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF NOT public.finish_confirmed_account_deletion('00000000-0000-4000-8000-0000000000c1','retain-1')
    OR NOT public.finish_confirmed_account_deletion('00000000-0000-4000-8000-0000000000c4','retain-4')
    THEN RAISE EXCEPTION 'Account deletion did not finish'; END IF;
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000c3','chat','deletion-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'Deleting a member with an unsettled hold freed the plan allowance'; END IF;
  IF public.coach_reserve_usage(gen_random_uuid(),'00000000-0000-4000-8000-0000000000c5','chat','deletion-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'Deleting a member with settled spend freed the plan allowance'; END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF EXISTS (SELECT FROM auth.users WHERE id IN ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000c4'))
    THEN RAISE EXCEPTION 'Deleted account still exists'; END IF;
  IF EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = '00000000-0000-4000-8000-0000000000e1')
    OR EXISTS (SELECT FROM public.coach_usage WHERE cost_usd_cents IN (5,7))
    THEN RAISE EXCEPTION 'Spend records outside the window survived the account deletion'; END IF;
  -- The amounts stay, but nothing links them to the person any more.
  IF (SELECT count(*) FROM public.coach_usage_reservations WHERE plan_id IN
        ('00000000-0000-4000-8000-0000000000d0','00000000-0000-4000-8000-0000000000d1') AND user_id IS NULL) <> 2
    OR EXISTS (SELECT FROM public.coach_usage_reservations WHERE user_id IN
        ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000c4'))
    OR EXISTS (SELECT FROM public.coach_usage WHERE user_id IN
        ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000c4'))
    OR (SELECT count(*) FROM public.coach_usage u JOIN public.coach_usage_reservations h ON h.id = u.reservation_id
          WHERE u.user_id IS NULL AND h.user_id IS NULL AND u.cost_usd_cents = 10) <> 1
    THEN RAISE EXCEPTION 'Detached spend rows are missing or still identify the deleted user'; END IF;
END $$;
ROLLBACK;
