-- SQL-level guards of commit_coach_confirmation_in_zone itself, independent of the route:
-- expired approvals, foreign conversations and owners, tool/kind pairing, cancelled and replayed
-- nonces, and that client roles cannot reach the confirmation internals. Rolls back with the fixture.
BEGIN;
DO $$
DECLARE
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  conv_a uuid := gen_random_uuid(); conv_b uuid := gen_random_uuid();
  meal uuid := gen_random_uuid(); meal2 uuid := gen_random_uuid(); item uuid := gen_random_uuid();
  rev uuid; res text; mutation jsonb; caught text; req uuid;
BEGIN
  INSERT INTO auth.users(id,email) VALUES(a,'probe-a@example.invalid'),(b,'probe-b@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conv_a,a),(conv_b,b);
  INSERT INTO public.meals(id,user_id,name,meal_type) VALUES(meal,a,'Lunch','lunch');
  SELECT revision INTO rev FROM public.coach_action_revisions WHERE user_id=a;
  mutation := jsonb_build_object('kind','remove_meal','mealId',meal);
  -- expired approval
  res := public.commit_coach_confirmation_in_zone(a,conv_a,'delete_meal','exp-1',now()-interval '1 second',current_date,rev,mutation,NULL,false,'UTC');
  IF res<>'unavailable' OR NOT EXISTS(SELECT FROM public.meals WHERE id=meal) OR EXISTS(SELECT FROM public.coach_confirmation_uses WHERE nonce_hash='exp-1') THEN
    RAISE EXCEPTION 'expired approval mutated or consumed: %',res; END IF;
  -- foreign conversation (B's conversation, A's data)
  res := public.commit_coach_confirmation_in_zone(a,conv_b,'delete_meal','foreign-1',now()+interval '1 minute',current_date,rev,mutation,NULL,false,'UTC');
  IF res<>'unavailable' OR NOT EXISTS(SELECT FROM public.meals WHERE id=meal) THEN RAISE EXCEPTION 'foreign conversation accepted: %',res; END IF;
  -- foreign owner cannot delete A's meal even with own conversation. Here and for the pairing
  -- below only the function's own refusal passes: any other error would hide a broken call.
  BEGIN
    res := public.commit_coach_confirmation_in_zone(b,conv_b,'delete_meal','foreign-2',now()+interval '1 minute',current_date,
      (SELECT revision FROM public.coach_action_revisions WHERE user_id=b),mutation,NULL,false,'UTC');
    RAISE EXCEPTION 'foreign owner delete returned %',res;
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Meal changed' THEN RAISE; END IF; END;
  IF NOT EXISTS(SELECT FROM public.meals WHERE id=meal) THEN RAISE EXCEPTION 'foreign owner removed meal'; END IF;
  -- wrong tool/kind pairing: ordinary tool name cannot carry a destructive kind
  BEGIN
    res := public.commit_coach_confirmation_in_zone(a,conv_a,'log_meal','kind-1',now()+interval '1 minute',current_date,rev,mutation,NULL,false,'UTC');
    RAISE EXCEPTION 'tool/kind mismatch accepted: %',res;
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Unsupported Coach action' THEN RAISE; END IF; END;
  IF NOT EXISTS(SELECT FROM public.meals WHERE id=meal) THEN RAISE EXCEPTION 'kind mismatch removed meal'; END IF;
  -- cancel consumes the nonce; later approval with same nonce cannot execute
  res := public.commit_coach_confirmation_in_zone(a,conv_a,'delete_meal','cancel-1',now()+interval '1 minute',current_date,rev,NULL,NULL,true,'UTC');
  IF res<>'cancelled' THEN RAISE EXCEPTION 'cancel: %',res; END IF;
  res := public.commit_coach_confirmation_in_zone(a,conv_a,'delete_meal','cancel-1',now()+interval '1 minute',current_date,rev,mutation,NULL,false,'UTC');
  IF res<>'used' OR NOT EXISTS(SELECT FROM public.meals WHERE id=meal) THEN RAISE EXCEPTION 'cancelled nonce executed: %',res; END IF;
  -- valid approval executes once with durable outcome; replay does nothing
  res := public.commit_coach_confirmation_in_zone(a,conv_a,'delete_meal','ok-1',now()+interval '1 minute',current_date,rev,mutation,NULL,false,'UTC');
  IF res<>'saved' OR EXISTS(SELECT FROM public.meals WHERE id=meal) THEN RAISE EXCEPTION 'valid approval: %',res; END IF;
  IF (SELECT count(*) FROM public.coach_audit WHERE user_id=a AND tool='delete_meal' AND result_summary='mutation-saved')<>1
     OR (SELECT count(*) FROM public.coach_confirmation_uses WHERE nonce_hash='ok-1' AND user_id=a)<>1 THEN RAISE EXCEPTION 'no durable outcome'; END IF;
  res := public.commit_coach_confirmation_in_zone(a,conv_a,'delete_meal','ok-1',now()+interval '1 minute',current_date,
    (SELECT revision FROM public.coach_action_revisions WHERE user_id=a),mutation,NULL,false,'UTC');
  IF res<>'used' OR (SELECT count(*) FROM public.coach_audit WHERE user_id=a AND result_summary='mutation-saved')<>1 THEN RAISE EXCEPTION 'replay: %',res; END IF;
  -- client roles have no execute / table access
  IF has_function_privilege('authenticated','public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text)','execute')
    OR has_function_privilege('anon','public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text)','execute')
    OR has_function_privilege('authenticated','public.commit_coach_tool(uuid,uuid,uuid,text,text,uuid,date,text,jsonb,jsonb,jsonb,jsonb,jsonb)','execute')
    OR has_table_privilege('authenticated','public.coach_confirmation_uses','insert,update,delete,select')
    OR has_table_privilege('authenticated','public.coach_workout_drafts','insert,update,delete,select')
    OR has_table_privilege('authenticated','public.coach_tool_receipts','insert,update,delete,select') THEN
    RAISE EXCEPTION 'client role reaches confirmation/transaction internals'; END IF;
  RAISE NOTICE 'PROBE confirmation OK';
END $$;
ROLLBACK;
