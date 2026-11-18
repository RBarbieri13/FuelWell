-- Exercise the same queries for two authenticated identities after all migrations.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000001', 'first@example.invalid'),
  ('00000000-0000-4000-8000-000000000002', 'second@example.invalid');
INSERT INTO public.coach_conversations (id, user_id) VALUES
  ('00000000-1111-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001'),
  ('00000000-1111-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002');
INSERT INTO public.coach_messages (conversation_id, role, content_jsonb)
SELECT id, 'user', jsonb_build_object('owner', user_id) FROM public.coach_conversations;
INSERT INTO public.user_app_state (user_id, store_key, state_jsonb)
SELECT id, 'onboarding_draft', jsonb_build_object('owner', id) FROM auth.users;
INSERT INTO public.user_weekly_meal_plans (user_id, week_start)
SELECT id, DATE '2026-11-16' FROM auth.users;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  account uuid;
BEGIN
  FOREACH account IN ARRAY ARRAY[
    '00000000-0000-4000-8000-000000000001'::uuid,
    '00000000-0000-4000-8000-000000000002'::uuid
  ] LOOP
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', account)::text, true);
    IF (SELECT count(*) FROM public.profiles) <> 1
      OR NOT EXISTS (SELECT FROM public.profiles WHERE id = account)
      OR (SELECT count(*) FROM public.coach_messages) <> 1
      OR NOT EXISTS (SELECT FROM public.coach_messages WHERE content_jsonb->>'owner' = account::text)
      OR (SELECT count(*) FROM public.user_app_state) <> 1
      OR NOT EXISTS (SELECT FROM public.user_app_state WHERE state_jsonb->>'owner' = account::text)
      OR (SELECT count(*) FROM public.user_weekly_meal_plans) <> 1
      OR NOT EXISTS (SELECT FROM public.user_weekly_meal_plans WHERE user_id = account)
    THEN
      RAISE EXCEPTION 'Authenticated account did not see exactly its own records';
    END IF;
  END LOOP;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.profiles) OR EXISTS (SELECT FROM public.coach_messages) THEN
    RAISE EXCEPTION 'Anonymous session can read private records';
  END IF;
END $$;
ROLLBACK;
