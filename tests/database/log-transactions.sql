-- Synthetic positive-path, stale-version, retry and rollback checks.
BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid(); conversation uuid := gen_random_uuid();
  meal uuid := gen_random_uuid(); ingredient uuid := gen_random_uuid(); operation uuid := gen_random_uuid();
  rev uuid; next_rev uuid; first jsonb; broken jsonb; result jsonb; stored jsonb; key uuid;
  plan jsonb := '{"plans":[{"planId":"plan-1"}],"session":{"sessionId":"set-session","loggedSets":[]}}';
BEGIN
  INSERT INTO auth.users(id,email) VALUES(owner_id,'data-fixture@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conversation,owner_id);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  SELECT revision INTO rev FROM public.coach_action_revisions WHERE user_id=owner_id;
  first := jsonb_build_object('id',meal,'name','Late dinner','loggedAt','2026-11-11T02:00:00Z','mealType','dinner','items',
    jsonb_build_array(jsonb_build_object('id',ingredient,'name','Rice','calories',200,'nutritionSource','manual','protein',2,'servings',1,'carbs',40,'fat',0)));
  next_rev := public.apply_log_change(owner_id,'2026-11-10','America/Chicago','save_meal',first,rev,operation);
  IF (SELECT calories_consumed FROM public.daily_logs WHERE user_id=owner_id) IS DISTINCT FROM 200 THEN RAISE EXCEPTION 'Totals missing'; END IF;
  IF (SELECT nutrition_source FROM public.meal_items WHERE id=ingredient) IS DISTINCT FROM 'manual' THEN RAISE EXCEPTION 'Provenance missing'; END IF;
  IF next_rev <> public.apply_log_change(owner_id,'2026-11-10','America/Chicago','save_meal',first,rev,operation) THEN RAISE EXCEPTION 'Retry mutated'; END IF;
  BEGIN
    PERFORM public.apply_log_change(owner_id,'2026-11-10','America/Chicago','save_meal',first,rev,gen_random_uuid());
    RAISE EXCEPTION 'Stale edit accepted';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  broken := jsonb_set(jsonb_set(first,'{name}','"Should roll back"'),'{items,0,calories}','"invalid"');
  BEGIN
    PERFORM public.apply_log_change(owner_id,'2026-11-10','America/Chicago','save_meal',broken,next_rev,gen_random_uuid());
    RAISE EXCEPTION 'Expected invalid numeric';
  EXCEPTION WHEN invalid_text_representation THEN NULL; END;
  IF (SELECT name FROM public.meals WHERE id=meal)<>'Late dinner' THEN RAISE EXCEPTION 'Partial meal edit'; END IF;

  -- A second worker reads the same saved plan. Retrying the same operation
  -- returns the first result without a duplicate workout audit event.
  key := gen_random_uuid(); result := '{"persisted":false,"modelResult":{"started":true}}';
  stored := public.commit_coach_tool(owner_id,conversation,key,'start_workout_session','input',next_rev,current_date,'UTC',
    result,NULL,plan,NULL,NULL);
  IF (SELECT state FROM public.coach_workout_drafts WHERE user_id=owner_id AND conversation_id=conversation)<>plan THEN RAISE EXCEPTION 'Session lost'; END IF;
  IF public.commit_coach_tool(owner_id,conversation,key,'start_workout_session','input',next_rev,current_date,'UTC',result,NULL,plan,NULL,NULL)<>stored
     OR (SELECT count(*) FROM public.coach_audit WHERE user_id=owner_id AND tool='start_workout_session')<>1 THEN RAISE EXCEPTION 'Duplicate workout start'; END IF;
  -- The count above is read before the retry inside the same statement becomes visible. Afterwards
  -- the saved event is still single and the retry has its own trace.
  IF (SELECT count(*) FROM public.coach_audit WHERE user_id=owner_id AND tool='start_workout_session' AND result_summary='mutation-saved')<>1
     OR (SELECT count(*) FROM public.coach_audit WHERE user_id=owner_id AND tool='start_workout_session' AND result_summary='receipt-replayed')<>1
     OR (SELECT count(*) FROM public.coach_audit WHERE user_id=owner_id AND tool='start_workout_session')<>2 THEN RAISE EXCEPTION 'Workout start retry not audited exactly once'; END IF;
  IF (SELECT expires_at FROM public.coach_workout_drafts WHERE user_id=owner_id) < now()+interval '23 hours' THEN RAISE EXCEPTION 'Missing session expiry'; END IF;
END;
$$;
ROLLBACK;
