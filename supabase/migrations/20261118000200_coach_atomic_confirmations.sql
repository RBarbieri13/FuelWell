-- A signed approval covers the owner's saved state at proposal time. Writers
-- on other screens advance the same revision in their own transaction.
CREATE TABLE public.coach_action_revisions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  revision uuid NOT NULL DEFAULT gen_random_uuid()
);
ALTER TABLE public.coach_action_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coach_action_revisions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coach_action_revisions TO authenticated;
CREATE POLICY "Read own Coach action revision" ON public.coach_action_revisions
  FOR SELECT TO authenticated USING (user_id = auth.uid());
GRANT SELECT, UPDATE ON public.coach_action_revisions TO service_role;

CREATE FUNCTION public.discard_stale_coach_undo() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  DELETE FROM public.coach_undo_receipts WHERE user_id=NEW.user_id AND revision<>NEW.revision;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.discard_stale_coach_undo() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER discard_stale_coach_undo AFTER UPDATE ON public.coach_action_revisions
  FOR EACH ROW EXECUTE FUNCTION public.discard_stale_coach_undo();

CREATE FUNCTION public.initialize_coach_action_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.coach_action_revisions(user_id) VALUES (NEW.id);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.initialize_coach_action_revision() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER initialize_coach_action_revision AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.initialize_coach_action_revision();
INSERT INTO public.coach_action_revisions(user_id) SELECT id FROM auth.users
  ON CONFLICT DO NOTHING;

CREATE FUNCTION public.advance_coach_action_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous_owner uuid;
  next_owner uuid;
BEGIN
  IF TG_TABLE_NAME = 'meal_items' THEN
    IF TG_OP <> 'INSERT' THEN SELECT user_id INTO previous_owner FROM public.meals WHERE id = OLD.meal_id; END IF;
    IF TG_OP <> 'DELETE' THEN SELECT user_id INTO next_owner FROM public.meals WHERE id = NEW.meal_id; END IF;
  ELSIF TG_TABLE_NAME = 'profiles' THEN
    IF TG_OP <> 'INSERT' THEN previous_owner := OLD.id; END IF;
    IF TG_OP <> 'DELETE' THEN next_owner := NEW.id; END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN previous_owner := OLD.user_id; END IF;
    IF TG_OP <> 'DELETE' THEN next_owner := NEW.user_id; END IF;
  END IF;
  UPDATE public.coach_action_revisions SET revision = gen_random_uuid()
    WHERE user_id IN (previous_owner, next_owner);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.advance_coach_action_revision() FROM PUBLIC, anon, authenticated;
DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['profiles', 'meals', 'meal_items', 'workout_sessions',
    'workout_exercises', 'workout_sets', 'activity_entries', 'grocery_lists', 'grocery_items',
    'body_log_entries', 'goal_plans', 'integration_daily_summaries'] LOOP
    EXECUTE format('CREATE TRIGGER advance_coach_action_revision AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.advance_coach_action_revision()', target);
  END LOOP;
END;
$$;

-- Only the authenticated server handler can consume or cancel an approval.
DROP POLICY "Users insert own coach confirmation uses" ON public.coach_confirmation_uses;
REVOKE ALL ON public.coach_confirmation_uses FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.commit_coach_confirmation(
  p_owner uuid, p_conversation uuid, p_tool text, p_nonce text, p_expires timestamptz,
  p_day date, p_revision uuid, p_mutation jsonb, p_context jsonb, p_cancel boolean
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  current_revision uuid;
  kind text := p_mutation->>'kind';
  entry jsonb;
  item jsonb;
  target_id uuid;
  workout_key text;
  affected integer;
  original_rows jsonb;
BEGIN
  SELECT revision INTO STRICT current_revision FROM public.coach_action_revisions
    WHERE user_id = p_owner FOR UPDATE;
  PERFORM 1 FROM public.coach_conversations
    WHERE id = p_conversation AND user_id = p_owner AND archived_at IS NULL FOR SHARE;
  IF NOT FOUND OR p_expires IS NULL OR p_expires <= clock_timestamp() THEN RETURN 'unavailable'; END IF;
  IF NOT p_cancel AND (current_revision IS DISTINCT FROM p_revision OR p_day <> current_date) THEN
    RETURN 'changed';
  END IF;
  INSERT INTO public.coach_confirmation_uses(nonce_hash, user_id, conversation_id, tool, expires_at)
    VALUES (p_nonce, p_owner, p_conversation, p_tool, p_expires) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 'used'; END IF;
  IF p_cancel THEN
    INSERT INTO public.coach_audit(user_id, tool, result_summary) VALUES (p_owner, p_tool, 'cancelled-confirmation');
    RETURN 'cancelled';
  END IF;
  IF NOT coalesce(CASE p_tool
    WHEN 'delete_meal' THEN kind = 'remove_meal'
    WHEN 'edit_meal' THEN kind = 'update_meal'
    WHEN 'delete_workout' THEN kind = 'remove_workout'
    WHEN 'clear_grocery_list' THEN kind = 'set_grocery' AND jsonb_array_length(p_mutation->'items') = 0
    WHEN 'update_preferences' THEN kind = 'set_preferences'
    WHEN 'update_goal_plan' THEN kind = 'set_goal_plan'
    WHEN 'undo_last_action' THEN kind IN ('remove_meal','update_meal','remove_workout','set_preferences')
      OR (p_mutation ? 'receiptId' AND kind IN ('add_meal','add_workout','set_grocery'))
    ELSE false END, false) THEN RAISE EXCEPTION 'Unsupported Coach action'; END IF;

  IF p_tool IN ('delete_meal','delete_workout','clear_grocery_list') AND p_mutation ? 'inverse' THEN
    original_rows := public.coach_original_rows(p_owner,p_day,p_mutation);
  END IF;
  IF p_tool='undo_last_action' AND p_mutation ? 'receiptId' THEN
    PERFORM public.restore_coach_undo(p_owner,p_conversation,p_day,p_revision,p_mutation);
  ELSIF kind IN ('remove_meal', 'update_meal') THEN
    target_id := (p_mutation->>'mealId')::uuid;
    IF kind = 'remove_meal' THEN
      DELETE FROM public.meals WHERE user_id = p_owner AND id = target_id AND logged_at::date = p_day;
    ELSE
      entry := p_mutation->'meal';
      UPDATE public.meals SET name = entry->>'name', meal_type = entry->>'mealType'
        WHERE user_id = p_owner AND id = target_id AND logged_at::date = p_day;
    END IF;
    IF NOT FOUND THEN RAISE EXCEPTION 'Meal changed'; END IF;
    IF kind = 'update_meal' THEN
      FOR item IN SELECT value FROM jsonb_array_elements(entry->'items') LOOP
        UPDATE public.meal_items SET custom_name = item->>'name', servings = (item->>'servings')::numeric,
          calories = (item->>'calories')::numeric, protein = (item->>'protein')::numeric,
          carbs = (item->>'carbs')::numeric, fat = (item->>'fat')::numeric
          WHERE meal_id = target_id AND id = (item->>'id')::uuid;
        IF NOT FOUND THEN RAISE EXCEPTION 'Meal item changed'; END IF;
      END LOOP;
    END IF;
    INSERT INTO public.daily_logs(user_id, log_date, calories_consumed, protein_consumed, carbs_consumed, fat_consumed)
      SELECT p_owner, p_day, round(coalesce(sum(i.calories),0)), coalesce(sum(i.protein),0),
        coalesce(sum(i.carbs),0), coalesce(sum(i.fat),0)
      FROM public.meals m JOIN public.meal_items i ON i.meal_id=m.id
      WHERE m.user_id=p_owner AND m.logged_at::date=p_day
      ON CONFLICT(user_id,log_date) DO UPDATE SET calories_consumed=excluded.calories_consumed,
        protein_consumed=excluded.protein_consumed, carbs_consumed=excluded.carbs_consumed,
        fat_consumed=excluded.fat_consumed, updated_at=now();
  ELSIF kind = 'remove_workout' THEN
    workout_key := p_mutation->>'workoutId';
    -- Match both legacy raw ids and the web repository's prefixed keys.
    IF p_mutation->>'source' = 'manual_activity' THEN
      DELETE FROM public.activity_entries WHERE user_id=p_owner AND activity_date=p_day
        AND idempotency_key IN (workout_key, 'activity-entry:'||p_day||':'||workout_key);
    ELSE
      DELETE FROM public.workout_sessions WHERE user_id=p_owner AND session_date=p_day
        AND idempotency_key IN (workout_key, 'workout-entry:'||p_day||':'||workout_key);
    END IF;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Workout changed'; END IF;
  ELSIF kind = 'set_grocery' THEN
    DELETE FROM public.grocery_items i USING public.grocery_lists l
      WHERE i.grocery_list_id=l.id AND i.user_id=p_owner AND l.user_id=p_owner
        AND l.list_date=p_day AND l.name='Grocery list';
  ELSIF kind = 'set_preferences' THEN
    UPDATE public.profiles SET preferences_jsonb=coalesce(preferences_jsonb,'{}')||(p_mutation->'patch')
      WHERE id=p_owner;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
  ELSIF kind = 'set_goal_plan' THEN
    entry := p_mutation->'plan';
    target_id := (entry->>'id')::uuid;
    INSERT INTO public.goal_plans(id,user_id,primary_goal,goal_reason,target_weight_kg,weekly_rate_kg,
      protein_strategy,training_priority,calorie_floor,calorie_ceiling,macro_targets,adaptation_policy,status)
    VALUES(target_id,p_owner,entry->>'primaryGoal',entry->>'goalReason',(entry->>'targetWeightKg')::numeric,
      (entry->>'weeklyRateKg')::numeric,entry->>'proteinStrategy',entry->>'trainingPriority',
      (entry->>'calorieFloor')::integer,(entry->>'calorieCeiling')::integer,entry->'macroTargets',
      entry->>'adaptationPolicy',entry->>'status')
    ON CONFLICT(id) DO UPDATE SET primary_goal=excluded.primary_goal,goal_reason=excluded.goal_reason,
      target_weight_kg=excluded.target_weight_kg,weekly_rate_kg=excluded.weekly_rate_kg,
      protein_strategy=excluded.protein_strategy,training_priority=excluded.training_priority,
      calorie_floor=excluded.calorie_floor,calorie_ceiling=excluded.calorie_ceiling,
      macro_targets=excluded.macro_targets,adaptation_policy=excluded.adaptation_policy,status=excluded.status,
      updated_at=now() WHERE goal_plans.user_id=p_owner;
    IF NOT FOUND THEN RAISE EXCEPTION 'Goal unavailable'; END IF;
    INSERT INTO public.goal_events(user_id,goal_plan_id,event_type,reason,after_jsonb)
      VALUES(p_owner,target_id,'updated','Coach goal tool update',entry);
  END IF;
  IF p_context IS NOT NULL THEN
    IF (p_context->>'date')::date IS DISTINCT FROM p_day THEN RAISE EXCEPTION 'Invalid context day'; END IF;
    target_id := NULL;
    IF p_context->'goalPlan'->>'id' NOT LIKE 'goal-default%' THEN
      SELECT id INTO STRICT target_id FROM public.goal_plans WHERE user_id=p_owner AND id=(p_context->'goalPlan'->>'id')::uuid;
    END IF;
    INSERT INTO public.daily_goal_contexts(user_id,goal_plan_id,context_date,targets_jsonb,totals_jsonb,
      remaining_jsonb,data_sources,guidance_jsonb)
    VALUES(p_owner,target_id,p_day,p_context->'targets',p_context->'totals',p_context->'remaining',
      ARRAY(SELECT jsonb_array_elements_text(p_context->'dataSources')),p_context->'guidance')
    ON CONFLICT(user_id,context_date) DO UPDATE SET goal_plan_id=excluded.goal_plan_id,
      targets_jsonb=excluded.targets_jsonb, totals_jsonb=excluded.totals_jsonb, remaining_jsonb=excluded.remaining_jsonb,
      data_sources=excluded.data_sources,guidance_jsonb=excluded.guidance_jsonb,updated_at=now();
  END IF;
  IF original_rows IS NOT NULL THEN
    SELECT revision INTO STRICT current_revision FROM public.coach_action_revisions WHERE user_id=p_owner;
    PERFORM public.remember_coach_undo(p_owner,p_conversation,p_day,current_revision,p_mutation->>'label',
      p_mutation->'inverse',original_rows);
  END IF;
  INSERT INTO public.coach_audit(user_id, tool, result_summary) VALUES (p_owner,p_tool,'mutation-saved');
  RETURN 'saved';
END;
$$;
REVOKE ALL ON FUNCTION public.commit_coach_confirmation(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_coach_confirmation(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean)
  TO service_role;

-- Ordinary grocery card actions are additive/toggles. Capture the pre-change
-- list with the save, so undo can restore even metadata absent from chat.
CREATE FUNCTION public.save_coach_grocery_change(p_owner uuid,p_conversation uuid,p_day date,p_revision uuid,
  p_tool text,p_items jsonb,p_inverse jsonb,p_label text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE
  revision_before uuid;
  before_rows jsonb;
  list_id uuid;
  item jsonb;
  ordinal integer := 0;
BEGIN
  IF p_tool NOT IN ('add_grocery_item','check_grocery_item','add_recipe_to_grocery_list')
    OR p_day<>current_date OR p_inverse->>'kind'<>'set_grocery' THEN RAISE EXCEPTION 'Invalid grocery change'; END IF;
  SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=p_owner FOR UPDATE;
  IF revision_before IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Grocery list changed'; END IF;
  PERFORM 1 FROM public.coach_conversations WHERE id=p_conversation AND user_id=p_owner AND archived_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conversation changed'; END IF;
  before_rows := public.coach_original_rows(p_owner,p_day,'{"kind":"set_grocery"}');
  SELECT id INTO list_id FROM public.grocery_lists WHERE user_id=p_owner AND list_date=p_day AND name='Grocery list';
  IF list_id IS NULL THEN
    INSERT INTO public.grocery_lists(user_id,list_date,name,source,idempotency_key)
      VALUES(p_owner,p_day,'Grocery list','app','grocery-list:'||p_day) RETURNING id INTO list_id;
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    INSERT INTO public.grocery_items(id,user_id,grocery_list_id,idempotency_key,name,quantity,unit,quantity_text,
      category,checked,checked_at,position,notes)
    VALUES((item->>'id')::uuid,p_owner,list_id,item->>'id',item->>'name',(item->>'quantity')::numeric,
      item->>'unit',item->>'quantity_text','Other',(item->>'checked')::boolean,
      CASE WHEN (item->>'checked')::boolean THEN now() END,ordinal,'{"source":"Coach"}')
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,quantity=excluded.quantity,unit=excluded.unit,
      quantity_text=excluded.quantity_text,checked=excluded.checked,
      checked_at=CASE WHEN excluded.checked=grocery_items.checked THEN grocery_items.checked_at ELSE excluded.checked_at END,
      position=excluded.position WHERE grocery_items.user_id=p_owner AND grocery_items.grocery_list_id=list_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Grocery item unavailable'; END IF;
    ordinal := ordinal+1;
  END LOOP;
  DELETE FROM public.grocery_items i WHERE i.user_id=p_owner AND i.grocery_list_id=list_id
    AND NOT EXISTS (SELECT FROM jsonb_array_elements(p_items) AS incoming(value) WHERE (incoming.value->>'id')::uuid=i.id);
  SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=p_owner;
  PERFORM public.remember_coach_undo(p_owner,p_conversation,p_day,revision_before,p_label,p_inverse,before_rows);
  INSERT INTO public.coach_audit(user_id,tool,result_summary) VALUES(p_owner,p_tool,'mutation-saved');
END;
$$;
REVOKE ALL ON FUNCTION public.save_coach_grocery_change(uuid,uuid,date,uuid,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_coach_grocery_change(uuid,uuid,date,uuid,text,jsonb,jsonb,text) TO service_role;
