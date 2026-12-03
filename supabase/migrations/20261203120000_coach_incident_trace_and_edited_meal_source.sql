-- Two Coach functions are replaced. No table, column, index or stored row changes.
--
-- 1. queue_coach_incident. A provider incident was filed under the id of the one attempt
--    that failed, so it could not be found from the action it belonged to. The caller now
--    passes the action's trace id as p_trace and the attempt id inside the incident. The
--    row keeps the attempt id as its own id, so each failed attempt is still recorded once
--    and a retry of the same attempt is still dropped, and takes the trace id as its
--    correlation id. A caller that sends no attempt id is stored exactly as before.
--
-- 2. commit_coach_confirmation_in_zone. A confirmed meal edit wrote the new numbers and
--    left the item's nutrition_source as it was, so a database item corrected from a photo
--    still read as database data. The source the server resolved for the edit is now
--    written with the numbers, in the same transaction, for the confirming owner's meal
--    only. An edit whose item carries no source keeps the stored one. Undoing the edit
--    goes through the same function and puts the earlier source back, including an
--    unrecorded one. The undo receipt is still stored against the revision the
--    transaction ends on.
--
-- Both are replaced inside one block under the five second lock timeout the other
-- migrations of this release use. Replacing a function waits on no table.
DO $migration$
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);

  CREATE OR REPLACE FUNCTION public.queue_coach_incident(p_owner uuid,p_trace uuid,p_incident jsonb) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path='' AS $fn$
    INSERT INTO public.coach_incident_outbox(id,user_id,correlation_id,incident)
      VALUES(
        CASE WHEN p_incident->>'attemptId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN (p_incident->>'attemptId')::uuid ELSE p_trace END,
        p_owner,p_trace,jsonb_strip_nulls(jsonb_build_object(
        'provider',p_incident->'provider','operation','coach_turn','failureClass',p_incident->'failureClass',
        'occurredAt',p_incident->'occurredAt','retryable',p_incident->'retryable','statusCode',p_incident->'statusCode',
        'model',p_incident->'model',
        'attemptId',CASE WHEN p_incident->>'attemptId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN p_incident->'attemptId' END)))
      ON CONFLICT(id) DO NOTHING;
  $fn$;
  REVOKE ALL ON FUNCTION public.queue_coach_incident(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
  GRANT EXECUTE ON FUNCTION public.queue_coach_incident(uuid,uuid,jsonb) TO service_role;

  CREATE OR REPLACE FUNCTION public.commit_coach_confirmation_in_zone(
    p_owner uuid,p_conversation uuid,p_tool text,p_nonce text,p_expires timestamptz,p_day date,p_revision uuid,
    p_mutation jsonb,p_context jsonb,p_cancel boolean,p_zone text
  ) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $fn$
  DECLARE outcome text; saved_revision uuid;
  BEGIN
    PERFORM set_config('TimeZone',p_zone,true);
    outcome := public.commit_coach_confirmation(p_owner,p_conversation,p_tool,p_nonce,p_expires,p_day,p_revision,p_mutation,p_context,p_cancel);
    IF outcome='saved' AND p_mutation->>'kind'='update_meal' THEN
      UPDATE public.meal_items i SET nutrition_source=edited.value->>'nutritionSource'
        FROM public.meals m, jsonb_array_elements(p_mutation->'meal'->'items') AS edited(value)
        WHERE m.id=(p_mutation->>'mealId')::uuid AND m.user_id=p_owner AND i.meal_id=m.id
          AND i.id=(edited.value->>'id')::uuid
          AND (p_tool='undo_last_action' OR edited.value->>'nutritionSource' IS NOT NULL)
          AND i.nutrition_source IS DISTINCT FROM edited.value->>'nutritionSource';
    END IF;
    IF outcome='saved' AND p_tool='edit_meal' AND p_mutation->'inverse'->>'kind'='update_meal' THEN
      SELECT revision INTO STRICT saved_revision FROM public.coach_action_revisions WHERE user_id=p_owner;
      PERFORM public.remember_coach_undo(p_owner,p_conversation,p_day,saved_revision,p_mutation->>'label',p_mutation->'inverse','{}');
    END IF;
    RETURN outcome;
  END;
  $fn$;
  REVOKE ALL ON FUNCTION public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text)
    FROM PUBLIC,anon,authenticated;
  GRANT EXECUTE ON FUNCTION public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text)
    TO service_role;
END $migration$;
