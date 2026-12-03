-- A Coach spend hold that outlives its deleted account must not keep the id the application
-- derived from the user id and the request key. The four hold ids below are what
-- providerAttemptIds gives for these users with Idempotency-Key 11111111-... and 22222222-...,
-- sequence 0 and 1; tests/unit/sec-04-08-detached-hold-id.test.ts pins them to that code.
-- One account is deleted through finish_confirmed_account_deletion and one directly, each
-- with a settled and an unsettled hold. Rolls back.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000071','unlink-function@example.invalid'),
  ('00000000-0000-4000-8000-000000000072','unlink-direct@example.invalid'),
  ('00000000-0000-4000-8000-000000000073','unlink-stays@example.invalid');
-- Each ceiling is 10 cents. Two settled at 3 and 4 cents, two unsettled: 27 of the plan's 36.
INSERT INTO public.coach_billing_plans VALUES ('00000000-0000-4000-8000-000000000081',36,60,true);
INSERT INTO public.coach_billing_members(user_id,plan_id)
  SELECT id,'00000000-0000-4000-8000-000000000081' FROM auth.users WHERE email LIKE 'unlink-%@example.invalid';
INSERT INTO public.coach_provider_rates VALUES ('unlink-fixture',90000,100,1000,NULL);
CREATE TEMP TABLE application_ids(id uuid PRIMARY KEY);
INSERT INTO application_ids VALUES
  ('6cf66db2-12af-8bfe-b6bd-eace474e3744'),('594d9ee1-d333-809c-b6c0-a58ad14085ff'),
  ('91b20ec5-7568-8ac0-b088-b16759c3b2d8'),('0a1bcb01-dfd4-8aab-b2b4-63b0f2ec289d');
GRANT SELECT ON application_ids TO service_role;
INSERT INTO public.account_delete_confirmation_uses(nonce_hash,user_id,expires_at) VALUES
  ('unlink-1','00000000-0000-4000-8000-000000000071',now()+interval '5 minutes');

SET LOCAL ROLE service_role;
DO $$
DECLARE
  by_function uuid := '00000000-0000-4000-8000-000000000071';
  directly uuid := '00000000-0000-4000-8000-000000000072';
BEGIN
  IF public.coach_reserve_usage('6cf66db2-12af-8bfe-b6bd-eace474e3744',by_function,'chat','unlink-fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage('594d9ee1-d333-809c-b6c0-a58ad14085ff',by_function,'chat','unlink-fixture',500,0,1000) <> 'reserved'
    OR public.coach_reserve_usage('91b20ec5-7568-8ac0-b088-b16759c3b2d8',directly,'chat','unlink-fixture',500,0,1000) <> 'reserved'
    OR public.coach_settle_usage('6cf66db2-12af-8bfe-b6bd-eace474e3744',by_function,30000,0,0) <> 3
    OR public.coach_settle_usage('91b20ec5-7568-8ac0-b088-b16759c3b2d8',directly,40000,0,0) <> 4
    OR public.coach_reserve_usage('0a1bcb01-dfd4-8aab-b2b4-63b0f2ec289d',directly,'chat','unlink-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'Fixture could not reserve and settle under the application ids'; END IF;
  IF NOT public.finish_confirmed_account_deletion(by_function,'unlink-1') THEN RAISE EXCEPTION 'Account deletion did not finish'; END IF;
END $$;
RESET ROLE;
DELETE FROM auth.users WHERE id = '00000000-0000-4000-8000-000000000072';

DO $$
DECLARE
  plan uuid := '00000000-0000-4000-8000-000000000081';
  stays uuid := '00000000-0000-4000-8000-000000000073';
BEGIN
  IF EXISTS (SELECT FROM public.coach_usage_reservations h JOIN application_ids a ON a.id = h.id)
    OR EXISTS (SELECT FROM public.coach_usage u JOIN application_ids a ON a.id = u.reservation_id)
    THEN RAISE EXCEPTION 'A retained spend record still carries the id the application derived for the deleted user'; END IF;
  -- All four holds stay, detached, with their amounts, and each settled cost is still tied to its hold.
  IF (SELECT count(*) FROM public.coach_usage_reservations WHERE plan_id = plan AND user_id IS NULL AND reserved_cents = 10) <> 4
    OR (SELECT array_agg(u.cost_usd_cents ORDER BY u.cost_usd_cents) FROM public.coach_usage u
          JOIN public.coach_usage_reservations h ON h.id = u.reservation_id
          WHERE h.plan_id = plan AND h.user_id IS NULL AND u.user_id IS NULL) IS DISTINCT FROM ARRAY[3,4]
    OR (SELECT sum(coalesce(u.cost_usd_cents, h.reserved_cents)) FROM public.coach_usage_reservations h
          LEFT JOIN public.coach_usage u ON u.reservation_id = h.id WHERE h.plan_id = plan) <> 27
    THEN RAISE EXCEPTION 'Detached spend rows changed, were lost or lost their settled cost'; END IF;
  -- The plan total is still 27: a 10-cent hold would pass 36, and fits once the limit is 37.
  SET LOCAL ROLE service_role;
  IF public.coach_reserve_usage(gen_random_uuid(),stays,'chat','unlink-fixture',500,0,1000) <> 'budget'
    THEN RAISE EXCEPTION 'The plan total dropped when the hold ids were replaced'; END IF;
  RESET ROLE;
  UPDATE public.coach_billing_plans SET rolling_limit_cents = 37 WHERE id = plan;
  SET LOCAL ROLE service_role;
  IF public.coach_reserve_usage(gen_random_uuid(),stays,'chat','unlink-fixture',500,0,1000) <> 'reserved'
    THEN RAISE EXCEPTION 'The plan total rose when the hold ids were replaced'; END IF;
  RESET ROLE;
END $$;

-- A hold whose user stays keeps its id.
DO $$
DECLARE
  stays uuid := '00000000-0000-4000-8000-000000000073';
BEGIN
  IF (SELECT count(*) FROM public.coach_usage_reservations WHERE user_id = stays) <> 1
    THEN RAISE EXCEPTION 'The remaining member''s hold is missing'; END IF;
  IF has_function_privilege('anon','public.coach_unlink_detached_hold()','execute')
    OR has_function_privilege('authenticated','public.coach_unlink_detached_hold()','execute')
    OR has_function_privilege('public','public.coach_unlink_detached_hold()','execute')
    THEN RAISE EXCEPTION 'A client role can execute the unlink trigger function'; END IF;
END $$;

-- An installation where 20261203090100 detached holds before this migration existed:
-- applying the migration replaces those ids as well, and applying it again is harmless.
INSERT INTO public.coach_usage_reservations(id,user_id,plan_id,operation,model,reserved_cents,input_rate,output_rate,search_rate)
  VALUES ('00000000-0000-4000-8000-000000000091',NULL,'00000000-0000-4000-8000-000000000081','chat','unlink-fixture',10,100,1000,0);
INSERT INTO public.coach_usage(user_id,cost_usd_cents,reservation_id) VALUES (NULL,5,'00000000-0000-4000-8000-000000000091');
\ir ../../supabase/migrations/20261203110100_unlink_detached_coach_holds.sql
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.coach_usage_reservations WHERE id = '00000000-0000-4000-8000-000000000091')
    OR (SELECT count(*) FROM public.coach_usage u JOIN public.coach_usage_reservations h ON h.id = u.reservation_id
          WHERE u.cost_usd_cents = 5 AND h.user_id IS NULL AND h.plan_id = '00000000-0000-4000-8000-000000000081') <> 1
    THEN RAISE EXCEPTION 'A hold detached before the migration kept its id or lost its cost'; END IF;
END $$;
ROLLBACK;
