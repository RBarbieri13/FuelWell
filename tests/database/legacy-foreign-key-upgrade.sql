-- An installation upgraded from before the composite owner foreign keys still carries the
-- old single-column keys, under whatever names its tooling generated. The upgrade
-- migration must remove exactly those and leave the schema equal to a fresh replay.
-- Everything happens in one transaction that rolls back.
BEGIN;
CREATE FUNCTION pg_temp.schema_snapshot() RETURNS SETOF text LANGUAGE sql AS $$
  SELECT 'constraint ' || c.conrelid::regclass || ' ' || c.conname || ' ' || pg_get_constraintdef(c.oid)
    FROM pg_constraint c WHERE c.connamespace = 'public'::regnamespace
  UNION ALL SELECT 'index ' || indexdef FROM pg_indexes WHERE schemaname = 'public'
  UNION ALL SELECT 'column ' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable
      || ' ' || coalesce(column_default, '') || ' ' || coalesce(generation_expression, '')
    FROM information_schema.columns WHERE table_schema = 'public'
  UNION ALL SELECT 'policy ' || tablename || ' ' || policyname || ' ' || cmd || ' ' || permissive
      || ' ' || roles::text || ' ' || coalesce(qual, '') || ' ' || coalesce(with_check, '')
    FROM pg_policies WHERE schemaname = 'public'
  UNION ALL SELECT 'trigger ' || tgrelid::regclass || ' ' || pg_get_triggerdef(oid)
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid::regclass::text LIKE 'public.%'
  UNION ALL SELECT 'privilege ' || table_name || ' ' || grantee || ' ' || privilege_type
    FROM information_schema.table_privileges
    WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated', 'service_role')
$$;
CREATE TEMP TABLE fresh_schema AS SELECT s FROM pg_temp.schema_snapshot() s;

INSERT INTO auth.users(id,email) VALUES ('d0000000-0000-4000-8000-00000000000d','legacy-upgrade@example.invalid');
INSERT INTO public.workout_sessions(id,user_id,title) VALUES ('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000d','legacy');
INSERT INTO public.workout_exercises(id,user_id,workout_session_id,name,position)
  VALUES ('d2000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000d','d1000000-0000-4000-8000-000000000001','ex',0);
INSERT INTO public.workout_sets(id,user_id,workout_session_id,workout_exercise_id,set_number)
  VALUES ('d3000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000d','d1000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001',1);
INSERT INTO public.grocery_lists(id,user_id) VALUES ('d4000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000d');
INSERT INTO public.grocery_items(id,user_id,grocery_list_id,name) VALUES ('d5000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000d','d4000000-0000-4000-8000-000000000001','milk');
INSERT INTO public.coach_conversations(id,user_id) VALUES ('d6000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000d');
INSERT INTO public.coach_messages(id,conversation_id,role) VALUES ('d7000000-0000-4000-8000-000000000001','d6000000-0000-4000-8000-000000000001','user');
INSERT INTO public.coach_uploaded_artifacts(id,user_id,conversation_id,message_id,attachment_id,file_name,media_type,kind)
  VALUES ('d8000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000d','d6000000-0000-4000-8000-000000000001',
    'd7000000-0000-4000-8000-000000000001','legacy','f.txt','text/plain','text');
CREATE TEMP TABLE row_counts AS SELECT
  (SELECT count(*) FROM public.workout_exercises) AS exercises, (SELECT count(*) FROM public.workout_sets) AS sets,
  (SELECT count(*) FROM public.grocery_items) AS items, (SELECT count(*) FROM public.coach_uploaded_artifacts) AS artifacts;

-- The older single-column relationships, with names no migration could have guessed.
ALTER TABLE public.workout_exercises ADD CONSTRAINT zz_legacy_exercise_session FOREIGN KEY (workout_session_id)
  REFERENCES public.workout_sessions(id) ON DELETE CASCADE;
ALTER TABLE public.workout_sets ADD CONSTRAINT "Legacy Set To Exercise" FOREIGN KEY (workout_exercise_id)
  REFERENCES public.workout_exercises(id) ON DELETE CASCADE;
ALTER TABLE public.grocery_items ADD CONSTRAINT grocery_items_old_list_1 FOREIGN KEY (grocery_list_id)
  REFERENCES public.grocery_lists(id) ON DELETE CASCADE;
ALTER TABLE public.coach_uploaded_artifacts ADD CONSTRAINT legacy_artifact_conversation FOREIGN KEY (conversation_id)
  REFERENCES public.coach_conversations(id) ON DELETE SET NULL;
ALTER TABLE public.coach_uploaded_artifacts ADD CONSTRAINT legacy_artifact_message FOREIGN KEY (message_id)
  REFERENCES public.coach_messages(id) ON DELETE SET NULL;
CREATE TEMP TABLE legacy_schema AS SELECT s FROM pg_temp.schema_snapshot() s;
DO $$
BEGIN
  IF (SELECT count(*) FROM (SELECT s FROM legacy_schema EXCEPT SELECT s FROM fresh_schema) x) <> 5 THEN
    RAISE EXCEPTION 'The legacy shape was not built; the comparison below would prove nothing';
  END IF;
END $$;

\ir ../../supabase/migrations/20261203090200_drop_redundant_single_column_fks.sql

DO $$
DECLARE
  extra text; missing text;
BEGIN
  SELECT string_agg(s, E'\n') INTO extra FROM (SELECT s FROM pg_temp.schema_snapshot() s EXCEPT SELECT s FROM fresh_schema) x;
  SELECT string_agg(s, E'\n') INTO missing FROM (SELECT s FROM fresh_schema EXCEPT SELECT s FROM pg_temp.schema_snapshot() s) x;
  IF extra IS NOT NULL OR missing IS NOT NULL THEN
    RAISE EXCEPTION E'Upgraded schema differs from a fresh replay.\nOnly upgraded:\n%\nOnly fresh:\n%', extra, missing;
  END IF;
  IF (SELECT row(exercises, sets, items, artifacts) FROM row_counts) IS DISTINCT FROM
     row((SELECT count(*) FROM public.workout_exercises), (SELECT count(*) FROM public.workout_sets),
         (SELECT count(*) FROM public.grocery_items), (SELECT count(*) FROM public.coach_uploaded_artifacts)) THEN
    RAISE EXCEPTION 'The upgrade changed stored rows';
  END IF;
END $$;

-- Running it again on the already-clean schema changes nothing.
\ir ../../supabase/migrations/20261203090200_drop_redundant_single_column_fks.sql
DO $$
BEGIN
  IF EXISTS (SELECT s FROM pg_temp.schema_snapshot() s EXCEPT SELECT s FROM fresh_schema) THEN
    RAISE EXCEPTION 'A second run changed the schema';
  END IF;
END $$;
ROLLBACK;
