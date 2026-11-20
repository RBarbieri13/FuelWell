BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid(); conversation uuid := gen_random_uuid(); message uuid := gen_random_uuid();
  owned_artifact uuid := gen_random_uuid();
BEGIN
  IF (SELECT count(*) FROM pg_constraint WHERE convalidated AND contype='f' AND conname IN
    ('workout_exercises_session_owner_fk','workout_sets_exercise_owner_fk','grocery_items_list_owner_fk',
     'artifact_conversation_owner_fk','artifact_message_conversation_fk'))<>5 THEN
    RAISE EXCEPTION 'Owner-aware foreign keys missing or unvalidated';
  END IF;
  INSERT INTO auth.users(id,email) VALUES(owner_id,'artifact-owner@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conversation,owner_id);
  INSERT INTO public.coach_messages(id,conversation_id,role) VALUES(message,conversation,'user');
  INSERT INTO public.coach_uploaded_artifacts(id,user_id,conversation_id,message_id,attachment_id,file_name,media_type,kind)
    VALUES(owned_artifact,owner_id,conversation,message,'fixture','fixture.txt','text/plain','text');
  DELETE FROM public.coach_conversations WHERE id=conversation;
  IF NOT EXISTS(SELECT FROM public.coach_uploaded_artifacts WHERE id=owned_artifact AND user_id=owner_id
    AND conversation_id IS NULL AND message_id IS NULL) THEN RAISE EXCEPTION 'Artifact was not safely detached'; END IF;
END;
$$;
ROLLBACK;
