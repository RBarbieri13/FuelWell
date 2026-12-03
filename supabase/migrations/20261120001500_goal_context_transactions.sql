-- One user-scoped transaction saves the goal plus its history, or the provider
-- account plus its dated summary. Existing grants and RLS apply throughout.
CREATE FUNCTION public.save_goal_with_history(p_owner uuid,p_goal jsonb,p_reason text,p_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  target uuid;
  prior public.goal_events%ROWTYPE;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_owner OR p_owner IS NULL THEN RAISE EXCEPTION 'Account changed'; END IF;
  PERFORM 1 FROM public.profiles WHERE id=p_owner FOR UPDATE;
  SELECT * INTO prior FROM public.goal_events WHERE id=p_key AND user_id=p_owner;
  IF FOUND THEN
    IF prior.after_jsonb IS DISTINCT FROM p_goal THEN RAISE EXCEPTION 'Retry changed'; END IF;
    RETURN prior.goal_plan_id;
  END IF;
  IF p_goal->>'id' LIKE 'goal-default%' THEN
    SELECT id INTO target FROM public.goal_plans WHERE user_id=p_owner AND status='active';
    target := coalesce(target,gen_random_uuid());
  ELSE target := (p_goal->>'id')::uuid; END IF;
  INSERT INTO public.goal_plans(id,user_id,primary_goal,goal_reason,target_weight_kg,weekly_rate_kg,protein_strategy,training_priority,
    calorie_floor,calorie_ceiling,macro_targets,adaptation_policy,status)
  VALUES(target,p_owner,p_goal->>'primaryGoal',p_goal->>'goalReason',(p_goal->>'targetWeightKg')::numeric,(p_goal->>'weeklyRateKg')::numeric,
    p_goal->>'proteinStrategy',p_goal->>'trainingPriority',(p_goal->>'calorieFloor')::int,(p_goal->>'calorieCeiling')::int,
    p_goal->'macroTargets',p_goal->>'adaptationPolicy',p_goal->>'status')
  ON CONFLICT(id) DO UPDATE SET primary_goal=excluded.primary_goal,goal_reason=excluded.goal_reason,target_weight_kg=excluded.target_weight_kg,
    weekly_rate_kg=excluded.weekly_rate_kg,protein_strategy=excluded.protein_strategy,training_priority=excluded.training_priority,
    calorie_floor=excluded.calorie_floor,calorie_ceiling=excluded.calorie_ceiling,macro_targets=excluded.macro_targets,
    adaptation_policy=excluded.adaptation_policy,status=excluded.status,updated_at=now() WHERE goal_plans.user_id=p_owner;
  IF NOT FOUND THEN RAISE EXCEPTION 'Goal unavailable'; END IF;
  INSERT INTO public.goal_events(id,user_id,goal_plan_id,event_type,reason,after_jsonb) VALUES(p_key,p_owner,target,'updated',p_reason,p_goal);
  RETURN target;
END;
$$;

CREATE FUNCTION public.save_integration_with_summary(p_owner uuid,p_summary jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE account_id uuid;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_owner OR p_owner IS NULL THEN RAISE EXCEPTION 'Account changed'; END IF;
  INSERT INTO public.connected_accounts(user_id,provider,status,metadata_jsonb,last_sync_at)
    VALUES(p_owner,p_summary->>'provider',p_summary->>'status',
      jsonb_strip_nulls(jsonb_build_object('sourceLabel',p_summary->'sourceLabel','note',p_summary->'note')),(p_summary->>'lastSyncAt')::timestamptz)
    ON CONFLICT(user_id,provider) DO UPDATE SET status=excluded.status,metadata_jsonb=excluded.metadata_jsonb,last_sync_at=excluded.last_sync_at,
      updated_at=now() RETURNING id INTO account_id;
  INSERT INTO public.integration_daily_summaries(user_id,connected_account_id,provider,summary_date,steps,active_calories,sleep_hours,
    stress_level,body_battery,recovery_label,workout_planned,confidence_jsonb,raw_jsonb)
    VALUES(p_owner,account_id,p_summary->>'provider',(p_summary->>'date')::date,(p_summary->>'steps')::int,(p_summary->>'activeCalories')::int,
      (p_summary->>'sleepHours')::numeric,p_summary->>'stressLevel',(p_summary->>'bodyBattery')::int,p_summary->>'recoveryLabel',
      p_summary->>'workoutPlanned',jsonb_build_object('status',p_summary->'status'),p_summary)
    ON CONFLICT(user_id,provider,summary_date) DO UPDATE SET connected_account_id=excluded.connected_account_id,steps=excluded.steps,
      active_calories=excluded.active_calories,sleep_hours=excluded.sleep_hours,stress_level=excluded.stress_level,body_battery=excluded.body_battery,
      recovery_label=excluded.recovery_label,workout_planned=excluded.workout_planned,confidence_jsonb=excluded.confidence_jsonb,
      raw_jsonb=excluded.raw_jsonb,updated_at=now();
END;
$$;
REVOKE ALL ON FUNCTION public.save_goal_with_history(uuid,jsonb,text,uuid),public.save_integration_with_summary(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_goal_with_history(uuid,jsonb,text,uuid),public.save_integration_with_summary(uuid,jsonb) TO authenticated;
