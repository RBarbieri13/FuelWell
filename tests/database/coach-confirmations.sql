-- Apply to the disposable migration fixture. Each check rolls back with it.
BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  conversation uuid := gen_random_uuid();
  meal uuid := gen_random_uuid();
  revision_before uuid;
  result text;
  mutation jsonb := jsonb_build_object('kind','remove_meal','mealId',meal);
BEGIN
  INSERT INTO auth.users(id,email) VALUES(owner_id,'coach-confirmation@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conversation,owner_id);
  INSERT INTO public.meals(id,user_id,name,meal_type) VALUES(meal,owner_id,'Lunch','lunch');
  SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=owner_id;
  INSERT INTO public.meal_items(meal_id,custom_name,calories) VALUES(meal,'Added later',125);
  result := public.commit_coach_confirmation(owner_id,conversation,'delete_meal','fixture-1',now()+interval '1 minute',
    current_date,revision_before,mutation,NULL,false);
  IF result <> 'changed' OR NOT EXISTS (SELECT FROM public.meals WHERE id=meal) THEN
    RAISE EXCEPTION 'Edited target accepted: %', result;
  END IF;
  SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=owner_id;
  BEGIN
    PERFORM public.commit_coach_confirmation(owner_id,conversation,'delete_meal','fixture-2',now()+interval '1 minute',
      current_date,revision_before,mutation,jsonb_build_object('date',current_date+1),false);
    RAISE EXCEPTION 'Malformed context accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Invalid context day' THEN RAISE; END IF;
  END;
  IF NOT EXISTS (SELECT FROM public.meals WHERE id=meal)
    OR EXISTS (SELECT FROM public.coach_confirmation_uses WHERE nonce_hash='fixture-2')
    OR EXISTS (SELECT FROM public.coach_audit WHERE user_id=owner_id) THEN
    RAISE EXCEPTION 'Partial change survived rollback';
  END IF;
  result := public.commit_coach_confirmation(owner_id,conversation,'delete_meal','fixture-2',now()+interval '1 minute',
    current_date,revision_before,mutation,NULL,false);
  IF result <> 'saved' OR EXISTS (SELECT FROM public.meals WHERE id=meal)
    OR (SELECT count(*) FROM public.coach_audit WHERE user_id=owner_id AND result_summary='mutation-saved') <> 1
    OR (SELECT count(*) FROM public.coach_confirmation_uses WHERE user_id=owner_id) <> 1
    OR (SELECT calories_consumed FROM public.daily_logs WHERE user_id=owner_id AND log_date=current_date) IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'Incomplete confirmed change';
  END IF;
  SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=owner_id;
  IF public.commit_coach_confirmation(owner_id,conversation,'delete_meal','fixture-2',now()+interval '1 minute',
    current_date,revision_before,mutation,NULL,false) <> 'used' THEN RAISE EXCEPTION 'Nonce reused'; END IF;
  IF has_function_privilege('authenticated',
    'public.commit_coach_confirmation(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean)','execute') THEN
    RAISE EXCEPTION 'Untrusted function access';
  END IF;
END;
$$;
ROLLBACK;

BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  conversation uuid := gen_random_uuid();
  meal uuid := gen_random_uuid();
  food uuid := gen_random_uuid();
  list_id uuid := gen_random_uuid();
  goal_id uuid := gen_random_uuid();
  tool text;
  mutation jsonb;
  revision_before uuid;
BEGIN
  INSERT INTO auth.users(id,email) VALUES(owner_id,'coach-confirmed-writes@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conversation,owner_id);
  INSERT INTO public.meals(id,user_id,name,meal_type) VALUES(meal,owner_id,'Lunch','lunch');
  INSERT INTO public.meal_items(id,meal_id,custom_name,calories) VALUES(food,meal,'Oats',200);
  INSERT INTO public.grocery_lists(id,user_id) VALUES(list_id,owner_id);
  INSERT INTO public.grocery_items(grocery_list_id,user_id,name) VALUES(list_id,owner_id,'Oats');
  INSERT INTO public.workout_sessions(user_id,title,idempotency_key) VALUES(owner_id,'Run','workout-entry:'||current_date||':s');
  INSERT INTO public.activity_entries(user_id,activity_type,idempotency_key) VALUES(owner_id,'walk','activity-entry:'||current_date||':a');
  PERFORM set_config('request.headers','{"x-fuelwell-correlation-id":"f232438e-77b6-4d22-87b2-c52938fbd4ce"}',true);
  FOR tool,mutation IN SELECT * FROM (VALUES
    ('edit_meal',jsonb_build_object('kind','update_meal','mealId',meal,'meal',jsonb_build_object('name','Breakfast',
      'mealType','breakfast','items',jsonb_build_array(jsonb_build_object('id',food,'name','Oats','servings',1,'calories',155,'protein',12,'carbs',22,'fat',0))))),
    ('delete_workout','{"kind":"remove_workout","workoutId":"s"}'::jsonb),
    ('delete_workout','{"kind":"remove_workout","workoutId":"a","source":"manual_activity"}'::jsonb),
    ('clear_grocery_list','{"kind":"set_grocery","items":[]}'::jsonb),
    ('update_preferences','{"kind":"set_preferences","patch":{"likes":["oats"]}}'::jsonb),
    ('update_goal_plan',jsonb_build_object('kind','set_goal_plan','plan',jsonb_build_object(
      'id',goal_id,'primaryGoal','gain','goalReason','test','proteinStrategy','standard','trainingPriority','general',
      'calorieFloor',1500,'calorieCeiling',2500,'macroTargets','{"calories":2000,"protein":150,"carbs":250,"fat":65}'::jsonb,'adaptationPolicy','conservative','status','active')))
  ) t(tool,mutation) LOOP
    SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=owner_id;
    IF public.commit_coach_confirmation(owner_id,conversation,tool,gen_random_uuid()::text,now()+interval '1 minute',
      current_date,revision_before,mutation,NULL,false) <> 'saved' THEN RAISE EXCEPTION 'Failed tool %',tool; END IF;
  END LOOP;
  BEGIN
    UPDATE public.goal_plans SET macro_targets=jsonb_set(macro_targets,'{calories}','1000') WHERE id=goal_id;
    RAISE EXCEPTION 'Goal calories outside the plan limits were accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.goal_plans SET macro_targets=macro_targets-'protein' WHERE id=goal_id;
    RAISE EXCEPTION 'Incomplete targets were accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT calories_consumed FROM public.daily_logs WHERE user_id=owner_id) IS DISTINCT FROM 155
    OR EXISTS (SELECT FROM public.grocery_items WHERE user_id=owner_id)
    OR EXISTS (SELECT FROM public.workout_sessions WHERE user_id=owner_id)
    OR EXISTS (SELECT FROM public.activity_entries WHERE user_id=owner_id)
    OR NOT EXISTS (SELECT FROM public.profiles WHERE id=owner_id AND preferences_jsonb->'likes'='["oats"]'::jsonb)
    OR NOT EXISTS (SELECT FROM public.goal_events WHERE goal_plan_id=goal_id)
    OR (SELECT count(*) FROM public.coach_audit WHERE user_id=owner_id AND result_summary IS NOT NULL
      AND ts IS NOT NULL AND correlation_id='f232438e-77b6-4d22-87b2-c52938fbd4ce') <> 6
    THEN RAISE EXCEPTION 'Confirmed changes or audit incomplete'; END IF;
END;
$$;
ROLLBACK;
