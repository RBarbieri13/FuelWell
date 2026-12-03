-- Upgrade installations that applied the original single-column relationships.
-- Validation deliberately stops the upgrade for inconsistent historical rows.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.workout_sessions'::regclass AND conname='workout_sessions_id_user_key') THEN
    ALTER TABLE public.workout_sessions ADD CONSTRAINT workout_sessions_id_user_key UNIQUE(id,user_id);
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.workout_exercises'::regclass AND conname='workout_exercises_id_session_user_key') THEN
    ALTER TABLE public.workout_exercises ADD CONSTRAINT workout_exercises_id_session_user_key UNIQUE(id,workout_session_id,user_id);
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.grocery_lists'::regclass AND conname='grocery_lists_id_user_key') THEN
    ALTER TABLE public.grocery_lists ADD CONSTRAINT grocery_lists_id_user_key UNIQUE(id,user_id);
  END IF;
END;
$$;

ALTER TABLE public.workout_exercises DROP CONSTRAINT IF EXISTS workout_exercises_session_owner_fk,
  ADD CONSTRAINT workout_exercises_session_owner_fk FOREIGN KEY(workout_session_id,user_id)
  REFERENCES public.workout_sessions(id,user_id) ON DELETE CASCADE;
ALTER TABLE public.workout_sets DROP CONSTRAINT IF EXISTS workout_sets_exercise_owner_fk,
  ADD CONSTRAINT workout_sets_exercise_owner_fk FOREIGN KEY(workout_exercise_id,workout_session_id,user_id)
  REFERENCES public.workout_exercises(id,workout_session_id,user_id) ON DELETE CASCADE;
ALTER TABLE public.grocery_items DROP CONSTRAINT IF EXISTS grocery_items_list_owner_fk,
  ADD CONSTRAINT grocery_items_list_owner_fk FOREIGN KEY(grocery_list_id,user_id)
  REFERENCES public.grocery_lists(id,user_id) ON DELETE CASCADE;

ALTER TABLE public.coach_conversations ADD CONSTRAINT coach_conversations_id_owner_key UNIQUE(id,user_id);
ALTER TABLE public.coach_messages ADD CONSTRAINT coach_messages_id_conversation_key UNIQUE(id,conversation_id);
-- Keep uploaded files available in history when their conversation is detached.
CREATE FUNCTION public.detach_artifact_message() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF OLD.conversation_id IS NOT NULL AND NEW.conversation_id IS NULL THEN
    NEW.message_id := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.detach_artifact_message() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER detach_artifact_message BEFORE UPDATE OF conversation_id ON public.coach_uploaded_artifacts
  FOR EACH ROW EXECUTE FUNCTION public.detach_artifact_message();

ALTER TABLE public.coach_uploaded_artifacts
  DROP CONSTRAINT IF EXISTS coach_uploaded_artifacts_conversation_id_fkey,
  DROP CONSTRAINT IF EXISTS coach_uploaded_artifacts_message_id_fkey,
  ADD CONSTRAINT artifact_message_requires_conversation CHECK (message_id IS NULL OR conversation_id IS NOT NULL),
  ADD CONSTRAINT artifact_conversation_owner_fk FOREIGN KEY(conversation_id,user_id)
    REFERENCES public.coach_conversations(id,user_id) ON DELETE SET NULL (conversation_id),
  ADD CONSTRAINT artifact_message_conversation_fk FOREIGN KEY(message_id,conversation_id)
    REFERENCES public.coach_messages(id,conversation_id) ON DELETE SET NULL (message_id);
