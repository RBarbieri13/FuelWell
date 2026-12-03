-- Apply to the disposable migration fixture. Each check rolls back with it.
-- A provider incident is filed under the action's trace id and keeps the attempt that failed.
BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  trace uuid := gen_random_uuid();
  first_attempt uuid := gen_random_uuid();
  second_attempt uuid := gen_random_uuid();
  legacy_trace uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id,email) VALUES(owner_id,'incident-trace@example.invalid');
  PERFORM public.queue_coach_incident(owner_id,trace,
    jsonb_build_object('failureClass','timeout','provider','anthropic','attemptId',first_attempt,'privateInput','omit this'));
  -- The same attempt sent again is one row; a second attempt of the same action is its own row.
  PERFORM public.queue_coach_incident(owner_id,trace,
    jsonb_build_object('failureClass','timeout','provider','anthropic','attemptId',first_attempt));
  PERFORM public.queue_coach_incident(owner_id,trace,
    jsonb_build_object('failureClass','rate_limited','provider','anthropic','attemptId',second_attempt));
  IF (SELECT count(*) FROM public.coach_audit WHERE user_id=owner_id AND tool='provider_incident' AND correlation_id=trace)<>2
    OR NOT EXISTS(SELECT FROM public.coach_audit WHERE id=first_attempt AND correlation_id=trace
      AND args_jsonb->>'attemptId'=first_attempt::text AND result_summary='provider_error:timeout' AND NOT args_jsonb ? 'privateInput')
    OR NOT EXISTS(SELECT FROM public.coach_audit WHERE id=second_attempt AND correlation_id=trace
      AND args_jsonb->>'attemptId'=second_attempt::text AND result_summary='provider_error:rate_limited')
    OR EXISTS(SELECT FROM public.coach_incident_outbox WHERE user_id=owner_id) THEN
    RAISE EXCEPTION 'Provider incidents are not filed under the action trace with their attempt';
  END IF;
  -- A value that is not an id is never used as the row id or kept.
  PERFORM public.queue_coach_incident(owner_id,legacy_trace,'{"failureClass":"timeout","attemptId":"not-an-id"}');
  IF NOT EXISTS(SELECT FROM public.coach_audit WHERE id=legacy_trace AND correlation_id=legacy_trace AND NOT args_jsonb ? 'attemptId') THEN
    RAISE EXCEPTION 'An incident without a valid attempt id is not stored under its trace';
  END IF;
  IF has_function_privilege('authenticated','public.queue_coach_incident(uuid,uuid,jsonb)','execute')
    OR has_function_privilege('anon','public.queue_coach_incident(uuid,uuid,jsonb)','execute')
    OR NOT has_function_privilege('service_role','public.queue_coach_incident(uuid,uuid,jsonb)','execute') THEN
    RAISE EXCEPTION 'Unexpected access to queue_coach_incident';
  END IF;
END;
$$;
ROLLBACK;
