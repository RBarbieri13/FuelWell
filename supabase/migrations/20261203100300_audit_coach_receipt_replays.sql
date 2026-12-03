-- A retry of one Coach action that finds its receipt returned the stored result and left
-- no trace, so repeated attempts of one request could not be told from a single one.
-- The receipt-found branch now appends one coach_audit row: the owner, the tool,
-- 'receipt-replayed' and the request id in args_jsonb. The row takes the retry's own
-- correlation id from the column default, and the request id ties it to the receipt and
-- to the other replays of the same request.
--
-- A client can resend one request without limit, and audit rows stay for the life of
-- the account, so a receipt is logged at most once a minute. Calls for one owner are
-- already serialized by the revision row lock taken at the top, so two concurrent
-- retries cannot both pass the check. Receipts expire after a day, which bounds one
-- receipt to 1440 rows.
--
-- Same function as in 20261120001400_coach_tool_transactions.sql plus that insert. It
-- adds rows only; nothing stored is read differently, changed or removed.
CREATE OR REPLACE FUNCTION public.commit_coach_tool(
  p_owner uuid,p_conversation uuid,p_request uuid,p_tool text,p_hash text,p_revision uuid,p_day date,p_zone text,
  p_result jsonb,p_context jsonb,p_workout jsonb,p_undo jsonb,p_grocery jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  revision_before uuid;
  receipt public.coach_tool_receipts%ROWTYPE;
  change jsonb;
  entry jsonb;
  goal_id uuid;
  action_kind text;
BEGIN
  SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=p_owner FOR UPDATE;
  PERFORM 1 FROM public.coach_conversations WHERE user_id=p_owner AND id=p_conversation AND archived_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conversation unavailable'; END IF;
  SELECT * INTO receipt FROM public.coach_tool_receipts WHERE user_id=p_owner AND request_id=p_request AND expires_at>now();
  IF FOUND THEN
    IF receipt.conversation_id<>p_conversation OR receipt.tool<>p_tool OR receipt.input_hash<>p_hash THEN RAISE EXCEPTION 'Retry changed'; END IF;
    IF NOT EXISTS(SELECT FROM public.coach_audit WHERE user_id=p_owner AND ts>now()-interval '1 minute' AND tool=p_tool
        AND result_summary='receipt-replayed' AND args_jsonb->>'request_id'=p_request::text) THEN
      INSERT INTO public.coach_audit(user_id,tool,args_jsonb,result_summary)
        VALUES(p_owner,p_tool,jsonb_build_object('request_id',p_request),'receipt-replayed');
    END IF;
    RETURN receipt.result;
  END IF;
  IF revision_before IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Data changed. Refresh and retry.' USING ERRCODE='40001'; END IF;
  FOR change IN SELECT value FROM jsonb_array_elements(coalesce(p_result->'mutations','[]')) LOOP
    action_kind := change->>'kind';
    CASE action_kind
    WHEN 'add_meal' THEN
      PERFORM public.apply_log_change(p_owner,p_day,p_zone,'save_meal',change->'meal',NULL,gen_random_uuid());
    WHEN 'add_workout' THEN
      PERFORM public.apply_log_change(p_owner,p_day,p_zone,'save_workout',change->'workout',NULL,gen_random_uuid());
    WHEN 'set_grocery' THEN
      PERFORM public.save_coach_grocery_change_in_zone(p_owner,p_conversation,p_day,p_revision,p_tool,p_grocery,
        p_undo->'inverse'->0,'the grocery list change',p_zone);
    WHEN 'add_body_log' THEN
      entry := change->'entry';
      INSERT INTO public.body_log_entries(user_id,entry_date,idempotency_key,weight_kg,mood,water_ml)
        VALUES(p_owner,(entry->>'date')::date,gen_random_uuid(),(entry->>'weightKg')::numeric,(entry->>'mood')::int,(entry->>'waterMl')::int)
        ON CONFLICT(user_id,entry_date) DO UPDATE SET weight_kg=coalesce(excluded.weight_kg,body_log_entries.weight_kg),
          mood=coalesce(excluded.mood,body_log_entries.mood),water_ml=coalesce(excluded.water_ml,body_log_entries.water_ml),
          recorded_at=now(),updated_at=now();
    ELSE RAISE EXCEPTION 'This mutation needs its dedicated confirmation or grocery transaction';
    END CASE;
  END LOOP;
  IF p_context IS NOT NULL THEN
    IF (p_context->>'date')::date IS DISTINCT FROM p_day THEN RAISE EXCEPTION 'Invalid context day'; END IF;
    IF p_context->'goalPlan'->>'id' NOT LIKE 'goal-default%' THEN
      SELECT id INTO STRICT goal_id FROM public.goal_plans WHERE user_id=p_owner AND id=(p_context->'goalPlan'->>'id')::uuid;
    END IF;
    INSERT INTO public.daily_goal_contexts(user_id,goal_plan_id,context_date,targets_jsonb,totals_jsonb,remaining_jsonb,data_sources,guidance_jsonb)
      VALUES(p_owner,goal_id,p_day,p_context->'targets',p_context->'totals',p_context->'remaining',
        ARRAY(SELECT jsonb_array_elements_text(p_context->'dataSources')),p_context->'guidance')
      ON CONFLICT(user_id,context_date) DO UPDATE SET goal_plan_id=excluded.goal_plan_id,targets_jsonb=excluded.targets_jsonb,
        totals_jsonb=excluded.totals_jsonb,remaining_jsonb=excluded.remaining_jsonb,data_sources=excluded.data_sources,
        guidance_jsonb=excluded.guidance_jsonb,updated_at=now();
  END IF;
  IF p_workout IS NOT NULL THEN
    INSERT INTO public.coach_workout_drafts(user_id,conversation_id,state,expires_at)
      VALUES(p_owner,p_conversation,p_workout,now()+interval '1 day')
      ON CONFLICT(user_id,conversation_id) DO UPDATE SET state=excluded.state,expires_at=excluded.expires_at;
  END IF;
  IF p_grocery IS NULL AND p_undo IS NOT NULL AND jsonb_array_length(p_undo->'inverse')=1 THEN
    SELECT revision INTO STRICT revision_before FROM public.coach_action_revisions WHERE user_id=p_owner;
    PERFORM public.remember_coach_undo(p_owner,p_conversation,p_day,revision_before,p_undo->>'label',p_undo->'inverse'->0,'{}');
  END IF;
  IF p_grocery IS NULL THEN
    INSERT INTO public.coach_audit(user_id,tool,result_summary) VALUES(p_owner,p_tool,'mutation-saved');
  END IF;
  DELETE FROM public.coach_tool_receipts WHERE user_id=p_owner AND expires_at<=now();
  INSERT INTO public.coach_tool_receipts VALUES(p_owner,p_request,p_conversation,p_tool,p_hash,p_result,now()+interval '1 day');
  RETURN p_result;
END;
$$;
REVOKE ALL ON FUNCTION public.commit_coach_tool(uuid,uuid,uuid,text,text,uuid,date,text,jsonb,jsonb,jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_coach_tool(uuid,uuid,uuid,text,text,uuid,date,text,jsonb,jsonb,jsonb,jsonb,jsonb) TO service_role;
