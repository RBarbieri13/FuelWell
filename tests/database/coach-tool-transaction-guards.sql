-- commit_coach_tool is all-or-nothing: a failing second step, a delete through an ordinary tool, a
-- stale revision and a foreign conversation save nothing; retries return the first receipt without
-- duplicates and a changed retry is refused. Rolls back with the fixture.
BEGIN;
DO $$
DECLARE
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  conv_a uuid := gen_random_uuid(); conv_b uuid := gen_random_uuid();
  meal uuid := gen_random_uuid(); keep uuid := gen_random_uuid(); item uuid := gen_random_uuid();
  rev uuid; req uuid := gen_random_uuid(); res jsonb; good jsonb; bad jsonb; before_n int;
BEGIN
  INSERT INTO auth.users(id,email) VALUES(a,'probe-a@example.invalid'),(b,'probe-b@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conv_a,a),(conv_b,b);
  INSERT INTO public.meals(id,user_id,name,meal_type) VALUES(keep,a,'Existing','lunch');
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SELECT revision INTO rev FROM public.coach_action_revisions WHERE user_id=a;
  good := jsonb_build_object('id',meal,'name','Dinner','loggedAt',now()::text,'mealType','dinner','items',
    jsonb_build_array(jsonb_build_object('id',item,'name','Rice','calories',200,'nutritionSource','manual','protein',2,'servings',1,'carbs',40,'fat',0)));
  -- two mutations: valid add_meal then a mutation kind the transaction refuses -> whole call rolls back
  BEGIN
    res := public.commit_coach_tool(a,conv_a,req,'log_meal','h',rev,current_date,'UTC',
      jsonb_build_object('persisted',true,'modelResult','{}'::jsonb,'mutations',jsonb_build_array(
        jsonb_build_object('kind','add_meal','meal',good), jsonb_build_object('kind','remove_meal','mealId',keep))),NULL,NULL,NULL,NULL);
    RAISE EXCEPTION 'two-step commit accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM='two-step commit accepted' THEN RAISE; END IF; END;
  IF EXISTS(SELECT FROM public.meals WHERE id=meal) OR NOT EXISTS(SELECT FROM public.meals WHERE id=keep)
     OR EXISTS(SELECT FROM public.coach_tool_receipts WHERE request_id=req) OR EXISTS(SELECT FROM public.coach_audit WHERE user_id=a) THEN
    RAISE EXCEPTION 'partial state survived a failing second step'; END IF;
  -- non-destructive transaction path cannot delete (remove_meal alone)
  BEGIN
    res := public.commit_coach_tool(a,conv_a,gen_random_uuid(),'log_meal','h',rev,current_date,'UTC',
      jsonb_build_object('persisted',true,'modelResult','{}'::jsonb,'mutations',jsonb_build_array(jsonb_build_object('kind','remove_meal','mealId',keep))),NULL,NULL,NULL,NULL);
    RAISE EXCEPTION 'delete via ordinary tool accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'delete via%' THEN RAISE; END IF; END;
  IF NOT EXISTS(SELECT FROM public.meals WHERE id=keep) THEN RAISE EXCEPTION 'ordinary tool deleted a meal'; END IF;
  -- stale revision -> serialization failure, nothing saved
  BEGIN
    PERFORM public.commit_coach_tool(a,conv_a,gen_random_uuid(),'log_meal','h',gen_random_uuid(),current_date,'UTC',
      jsonb_build_object('persisted',true,'modelResult','{}'::jsonb,'mutations',jsonb_build_array(jsonb_build_object('kind','add_meal','meal',good))),NULL,NULL,NULL,NULL);
    RAISE EXCEPTION 'stale revision accepted';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  IF EXISTS(SELECT FROM public.meals WHERE id=meal) THEN RAISE EXCEPTION 'stale write saved'; END IF;
  -- valid single commit, then retry returns same receipt without duplicate
  res := public.commit_coach_tool(a,conv_a,req,'log_meal','h',rev,current_date,'UTC',
    jsonb_build_object('persisted',true,'modelResult','{}'::jsonb,'mutations',jsonb_build_array(jsonb_build_object('kind','add_meal','meal',good))),NULL,NULL,NULL,NULL);
  IF NOT EXISTS(SELECT FROM public.meals WHERE id=meal) THEN RAISE EXCEPTION 'valid commit missing'; END IF;
  PERFORM public.commit_coach_tool(a,conv_a,req,'log_meal','h',rev,current_date,'UTC',
    jsonb_build_object('persisted',true,'modelResult','{}'::jsonb,'mutations',jsonb_build_array(jsonb_build_object('kind','add_meal','meal',good))),NULL,NULL,NULL,NULL);
  IF (SELECT count(*) FROM public.meals WHERE user_id=a AND id=meal)<>1
     OR (SELECT count(*) FROM public.coach_audit WHERE user_id=a AND tool='log_meal' AND result_summary='mutation-saved')<>1
     OR (SELECT count(*) FROM public.coach_audit WHERE user_id=a AND tool='log_meal' AND result_summary='receipt-replayed')<>1
     OR (SELECT count(*) FROM public.coach_audit WHERE user_id=a AND tool='log_meal')<>2 THEN RAISE EXCEPTION 'retry duplicated'; END IF;
  -- retry with changed input hash is rejected
  BEGIN
    PERFORM public.commit_coach_tool(a,conv_a,req,'log_meal','different',rev,current_date,'UTC','{"persisted":true,"modelResult":{}}'::jsonb,NULL,NULL,NULL,NULL);
    RAISE EXCEPTION 'changed retry accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'changed retry%' THEN RAISE; END IF; END;
  IF (SELECT count(*) FROM public.coach_audit WHERE user_id=a AND tool='log_meal')<>2 THEN RAISE EXCEPTION 'refused retry was audited'; END IF;
  -- foreign conversation: B cannot attach a workout draft or tool receipt to A's conversation
  BEGIN
    PERFORM public.commit_coach_tool(b,conv_a,gen_random_uuid(),'start_workout_session','h',
      (SELECT revision FROM public.coach_action_revisions WHERE user_id=b),current_date,'UTC','{"persisted":false,"modelResult":{}}'::jsonb,NULL,'{"plans":[]}'::jsonb,NULL,NULL);
    RAISE EXCEPTION 'foreign conversation draft accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'foreign conversation%' THEN RAISE; END IF; END;
  IF EXISTS(SELECT FROM public.coach_workout_drafts WHERE user_id=b) THEN RAISE EXCEPTION 'draft stored for foreign conversation'; END IF;
  -- An expired receipt is not served: the same request id with changed input is a new commit, not a
  -- refused retry. The route filters drafts on expires_at in TypeScript, out of reach here, so the
  -- draft is checked through the function that writes it: a new commit replaces an expired draft.
  UPDATE public.coach_tool_receipts SET expires_at=now()-interval '1 second' WHERE user_id=a AND request_id=req;
  INSERT INTO public.coach_workout_drafts(user_id,conversation_id,state,expires_at) VALUES(a,conv_a,'{"plans":[]}',now()-interval '1 second');
  SELECT revision INTO rev FROM public.coach_action_revisions WHERE user_id=a;
  res := public.commit_coach_tool(a,conv_a,req,'start_workout_session','different',rev,current_date,'UTC',
    '{"persisted":false,"modelResult":{"fresh":true}}'::jsonb,NULL,'{"plans":[{"id":"fresh"}]}'::jsonb,NULL,NULL);
  IF res->'modelResult'->>'fresh' IS DISTINCT FROM 'true'
     OR (SELECT input_hash FROM public.coach_tool_receipts WHERE user_id=a AND request_id=req AND expires_at>now()) IS DISTINCT FROM 'different' THEN
    RAISE EXCEPTION 'expired receipt served'; END IF;
  IF NOT EXISTS(SELECT FROM public.coach_workout_drafts WHERE user_id=a AND conversation_id=conv_a
       AND state='{"plans":[{"id":"fresh"}]}'::jsonb AND expires_at>now()) THEN RAISE EXCEPTION 'expired draft not replaced'; END IF;
  RAISE NOTICE 'PROBE transaction OK';
END $$;
ROLLBACK;
