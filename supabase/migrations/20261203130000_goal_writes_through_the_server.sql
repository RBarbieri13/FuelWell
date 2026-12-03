-- Goal targets and their approval history are written by the server only.
--
-- Until now the confirmation a high-impact goal change needs was enforced in one route.
-- A signed-in member could still change their own targets and their own goal_events rows
-- with their own token through the Data API, and could call save_goal_with_history
-- directly. After this migration:
--
--   * Role authenticated can read its own goal_plans, goal_events and profiles rows, but
--     cannot insert, update or delete goal_plans or goal_events, cannot change
--     profiles.calorie_target, protein_target, carbs_target, fat_target or
--     onboarding_complete, and cannot execute a function that writes them. It keeps UPDATE
--     on every other profiles column and loses INSERT and DELETE on profiles, which the
--     app never used. Row-level security stays on.
--   * Every target write goes through SECURITY DEFINER functions that only service_role may
--     execute. The server calls them after it has verified the session, with the owner
--     taken from that session.
--   * One transaction per write: the change and its goal_events row succeed or fail
--     together. before_jsonb is the stored state read under the owner's lock, after_jsonb
--     the new values, and goal_events.approval says whether a confirmation stands behind
--     the row. A write is refused when the stored state differs from the state its caller
--     decided on (SQLSTATE FWG01), and a confirmation is spent by its first use (FWG02).
--   * goal_events rows can be changed or deleted by nobody: not by the member and not by
--     service_role. They leave with their account (ON DELETE CASCADE from profiles), and
--     only the functions below add them.
--
-- Stored rows: none is rewritten. goal_events gains a nullable column, NULL on every
-- existing row. Rows written before this migration whose reason starts with
-- 'User-confirmed high-impact goal change' are NOT marked: the member could write that
-- text, so it proves nothing.
--
-- Locks: the first block takes ACCESS EXCLUSIVE on goal_events for the new column and its
-- constraint (catalog changes only) and gives up after five seconds on a busy table; a
-- re-run is safe. Validating the constraint reads goal_events once under SHARE UPDATE
-- EXCLUSIVE, which blocks neither readers nor writers, with the same five second limit.
-- Applied with --single-transaction the ACCESS EXCLUSIVE lock is held until the file
-- commits. Grants and function definitions lock no table.
--
-- Later migrations that add a profiles column must grant UPDATE on it to authenticated
-- themselves if the member writes it; tests/database/goal-writes-through-the-server.sql
-- fails on a column that is neither granted nor listed there as server-only.
--
-- Preflight, read-only. The first query sizes the constraint validation; the second lists
-- sessions that would make the first block time out:
--   SELECT count(*) FROM public.goal_events;
--   SELECT a.pid, a.state, a.xact_start, l.mode FROM pg_locks l JOIN pg_stat_activity a USING (pid)
--     WHERE l.relation = 'public.goal_events'::regclass AND a.pid <> pg_backend_pid();
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  ALTER TABLE public.goal_events ADD COLUMN IF NOT EXISTS approval text;
  IF NOT EXISTS (SELECT FROM pg_constraint
      WHERE conrelid = 'public.goal_events'::regclass AND conname = 'goal_events_approval_known') THEN
    ALTER TABLE public.goal_events ADD CONSTRAINT goal_events_approval_known
      CHECK (approval IN ('user-confirmed', 'coach-confirmed')) NOT VALID;
  END IF;
END $$;
-- Its own block, so an autocommit replay has released ACCESS EXCLUSIVE before the scan.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  ALTER TABLE public.goal_events VALIDATE CONSTRAINT goal_events_approval_known;
END $$;
COMMENT ON COLUMN public.goal_events.approval IS
  'Which confirmation stands behind this change. user-confirmed: the member confirmed a high-impact change with a single-use token the server issued for exactly this change from exactly the state in before_jsonb. coach-confirmed: the member confirmed a Coach confirmation card. NULL: no confirmation was required, or the row predates 20261203130000, when members could write this table themselves.';

REVOKE ALL ON TABLE public.goal_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.goal_events TO anon, authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.goal_plans FROM PUBLIC, anon, authenticated;

-- A table-level REVOKE also removes the column grants, so on a re-run the member would be
-- without UPDATE between the two statements; one block keeps them together.
DO $$
DECLARE
  member_columns text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO member_columns FROM pg_attribute
    WHERE attrelid = 'public.profiles'::regclass AND attnum > 0 AND NOT attisdropped
      AND attname NOT IN ('calorie_target', 'protein_target', 'carbs_target', 'fat_target', 'onboarding_complete');
  -- DELETE goes too: a profile row takes its goal_events rows with it, and only account
  -- deletion, which does not run as the member, may remove either.
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
  EXECUTE format('GRANT UPDATE (%s) ON TABLE public.profiles TO authenticated', member_columns);
END $$;

DROP FUNCTION IF EXISTS public.save_goal_with_history(uuid, jsonb, text, uuid);

CREATE OR REPLACE FUNCTION public.goal_plan_as_json(p_plan public.goal_plans) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object('id', p_plan.id, 'primaryGoal', p_plan.primary_goal,
    'goalReason', p_plan.goal_reason, 'targetWeightKg', p_plan.target_weight_kg, 'weeklyRateKg', p_plan.weekly_rate_kg,
    'proteinStrategy', p_plan.protein_strategy, 'trainingPriority', p_plan.training_priority,
    'calorieFloor', p_plan.calorie_floor, 'calorieCeiling', p_plan.calorie_ceiling, 'macroTargets', p_plan.macro_targets,
    'adaptationPolicy', p_plan.adaptation_policy, 'status', p_plan.status))
$$;

-- Everything the server reads to decide whether a goal change needs confirmation, and
-- everything a write is checked against under the owner's lock. NULL when the account has
-- no profile row.
--
-- firstTargetWrite marks the one write that has nothing to change from: onboarding is not
-- complete, the targets are still the column defaults (2000, 150, 250, 65), and the
-- account has no goal plan and no goal history. Every part of that is state only the
-- functions in this file can write, and each of them adds a goal_events row when it
-- changes a target, so the mark cannot be brought back.
CREATE OR REPLACE FUNCTION public.goal_target_state(p_owner uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'profile', jsonb_build_object('calories', p.calorie_target, 'protein', p.protein_target,
      'carbs', p.carbs_target, 'fat', p.fat_target),
    'onboardingComplete', coalesce(p.onboarding_complete, false),
    'plan', (SELECT public.goal_plan_as_json(g) FROM public.goal_plans g WHERE g.user_id = p.id AND g.status = 'active'),
    'firstTargetWrite', NOT coalesce(p.onboarding_complete, false)
      AND (coalesce(p.calorie_target, 2000), coalesce(p.protein_target, 150), coalesce(p.carbs_target, 250),
        coalesce(p.fat_target, 65)) = (2000, 150, 250, 65)
      AND NOT EXISTS (SELECT FROM public.goal_plans g WHERE g.user_id = p.id)
      AND NOT EXISTS (SELECT FROM public.goal_events e WHERE e.user_id = p.id))
  FROM public.profiles p WHERE p.id = p_owner
$$;

-- The plan write and its history row, shared by the server's goal save and by the Coach
-- confirmation. Callers hold the owner's lock and pass the state they read under it.
-- When the written row exists and is not the active plan, its stored values are added to
-- the record as replacedPlan, because the state holds only the active one.
CREATE OR REPLACE FUNCTION public.write_goal_plan_with_history(
  p_owner uuid, p_goal jsonb, p_reason text, p_approval text, p_key uuid, p_state jsonb
) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  target uuid;
  replaced jsonb;
BEGIN
  IF p_goal->>'id' LIKE 'goal-default%' THEN
    target := coalesce((p_state->'plan'->>'id')::uuid, gen_random_uuid());
  ELSE target := (p_goal->>'id')::uuid; END IF;
  SELECT public.goal_plan_as_json(g) INTO replaced FROM public.goal_plans g
    WHERE g.id = target AND g.user_id = p_owner AND g.status <> 'active';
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
  INSERT INTO public.goal_events(id,user_id,goal_plan_id,event_type,reason,before_jsonb,after_jsonb,approval)
    VALUES(p_key,p_owner,target,'updated',p_reason,
      CASE WHEN replaced IS NULL THEN p_state ELSE p_state || jsonb_build_object('replacedPlan', replaced) END,
      p_goal,p_approval);
  RETURN target;
END;
$$;

-- The server's goal plan save. p_before is the state the server decided on (whether the
-- change is high-impact, and which confirmation covers it); p_confirmed says a member's
-- confirmation stands behind it, and then p_key is derived from that confirmation's nonce.
--   FWG02: this confirmation was already used. Checked first, so a replay is refused even
--          after the account has returned to the state the confirmation was issued for.
--   FWG01: the stored state is no longer p_before. Nothing is written.
-- An unconfirmed retry with the same key and the same plan returns the first result.
CREATE OR REPLACE FUNCTION public.save_goal_with_history(
  p_owner uuid, p_goal jsonb, p_before jsonb, p_confirmed boolean, p_reason text, p_key uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior public.goal_events%ROWTYPE;
  stored jsonb;
BEGIN
  IF p_owner IS NULL OR p_key IS NULL OR p_confirmed IS NULL OR p_before IS NULL THEN RAISE EXCEPTION 'Goal change incomplete'; END IF;
  PERFORM 1 FROM public.coach_action_revisions WHERE user_id = p_owner FOR UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = p_owner FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
  SELECT * INTO prior FROM public.goal_events WHERE id = p_key;
  IF FOUND THEN
    IF p_confirmed OR prior.approval IS NOT NULL THEN
      RAISE EXCEPTION 'Confirmation already used' USING ERRCODE = 'FWG02';
    END IF;
    IF prior.user_id <> p_owner OR prior.after_jsonb IS DISTINCT FROM p_goal THEN RAISE EXCEPTION 'Retry changed'; END IF;
    RETURN prior.goal_plan_id;
  END IF;
  stored := public.goal_target_state(p_owner);
  IF stored IS DISTINCT FROM p_before THEN
    RAISE EXCEPTION 'Stored goal targets changed' USING ERRCODE = 'FWG01';
  END IF;
  RETURN public.write_goal_plan_with_history(p_owner, p_goal, p_reason,
    CASE WHEN p_confirmed THEN 'user-confirmed' END, p_key, stored);
END;
$$;

-- The server's save of the profile's daily targets, and of onboarding_complete with them.
-- Same contract as above. A call that changes nothing writes nothing.
CREATE OR REPLACE FUNCTION public.save_profile_targets_with_history(
  p_owner uuid, p_targets jsonb, p_before jsonb, p_confirmed boolean, p_complete_onboarding boolean, p_reason text, p_key uuid
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  stored jsonb;
  after jsonb;
  completes boolean;
BEGIN
  IF p_owner IS NULL OR p_key IS NULL OR p_confirmed IS NULL OR p_complete_onboarding IS NULL OR p_before IS NULL
      OR p_targets->>'calories' IS NULL OR p_targets->>'protein' IS NULL OR p_targets->>'carbs' IS NULL OR p_targets->>'fat' IS NULL THEN
    RAISE EXCEPTION 'Target change incomplete';
  END IF;
  PERFORM 1 FROM public.coach_action_revisions WHERE user_id = p_owner FOR UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = p_owner FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
  IF p_confirmed AND EXISTS (SELECT FROM public.goal_events WHERE id = p_key) THEN
    RAISE EXCEPTION 'Confirmation already used' USING ERRCODE = 'FWG02';
  END IF;
  stored := public.goal_target_state(p_owner);
  IF stored IS DISTINCT FROM p_before THEN
    RAISE EXCEPTION 'Stored goal targets changed' USING ERRCODE = 'FWG01';
  END IF;
  after := jsonb_build_object('calories', (p_targets->>'calories')::integer, 'protein', (p_targets->>'protein')::integer,
    'carbs', (p_targets->>'carbs')::integer, 'fat', (p_targets->>'fat')::integer);
  completes := p_complete_onboarding AND NOT (stored->>'onboardingComplete')::boolean;
  IF stored->'profile' = after AND NOT completes THEN RETURN; END IF;
  UPDATE public.profiles SET calorie_target = (after->>'calories')::integer, protein_target = (after->>'protein')::integer,
    carbs_target = (after->>'carbs')::integer, fat_target = (after->>'fat')::integer,
    onboarding_complete = coalesce(onboarding_complete, false) OR p_complete_onboarding
    WHERE id = p_owner;
  INSERT INTO public.goal_events(id,user_id,goal_plan_id,event_type,reason,before_jsonb,after_jsonb,approval)
    VALUES(p_key,p_owner,NULL,'updated',p_reason,stored,
      CASE WHEN completes THEN after || '{"onboardingComplete":true}'::jsonb ELSE after END,
      CASE WHEN p_confirmed THEN 'user-confirmed' END);
END;
$$;

-- The Coach confirmation, unchanged except for its goal plan branch: the plan and its
-- history row are now written by write_goal_plan_with_history, so the row carries the
-- stored state as before_jsonb and approval 'coach-confirmed'. Every Coach goal change
-- already needs a single-use confirmation bound to the account's revision.
CREATE OR REPLACE FUNCTION public.commit_coach_confirmation(
  p_owner uuid, p_conversation uuid, p_tool text, p_nonce text, p_expires timestamptz,
  p_day date, p_revision uuid, p_mutation jsonb, p_context jsonb, p_cancel boolean
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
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
    PERFORM public.write_goal_plan_with_history(p_owner, entry, 'Coach goal tool update', 'coach-confirmed',
      gen_random_uuid(), public.goal_target_state(p_owner));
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

REVOKE ALL ON FUNCTION public.goal_plan_as_json(public.goal_plans),
  public.write_goal_plan_with_history(uuid, jsonb, text, text, uuid, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.goal_target_state(uuid),
  public.save_goal_with_history(uuid, jsonb, jsonb, boolean, text, uuid),
  public.save_profile_targets_with_history(uuid, jsonb, jsonb, boolean, boolean, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.goal_target_state(uuid),
  public.save_goal_with_history(uuid, jsonb, jsonb, boolean, text, uuid),
  public.save_profile_targets_with_history(uuid, jsonb, jsonb, boolean, boolean, text, uuid)
  TO service_role;
