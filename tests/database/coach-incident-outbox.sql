BEGIN;
CREATE FUNCTION pg_temp.fail_fixture_incident() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.tool='provider_incident' THEN RAISE EXCEPTION 'fixture sink unavailable'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER fixture_incident_sink BEFORE INSERT ON public.coach_audit
  FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_fixture_incident();
DO $$
DECLARE owner_id uuid := gen_random_uuid(); trace uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id,email) VALUES(owner_id,'outbox@example.invalid');
  PERFORM public.queue_coach_incident(owner_id,trace,'{"failureClass":"timeout","provider":"anthropic","privateInput":"omit this"}');
  IF NOT EXISTS(SELECT FROM public.coach_incident_outbox WHERE id=trace AND NOT incident ? 'privateInput')
    THEN RAISE EXCEPTION 'Missing sanitized outbox event'; END IF;
  DROP TRIGGER fixture_incident_sink ON public.coach_audit;
  INSERT INTO public.coach_audit(user_id,tool,result_summary) VALUES(owner_id,'fixture','tool-completed');
  PERFORM public.queue_coach_incident(owner_id,trace,'{"failureClass":"timeout","provider":"anthropic"}');
  IF EXISTS(SELECT FROM public.coach_incident_outbox WHERE id=trace) OR
    (SELECT count(*) FROM public.coach_audit WHERE correlation_id=trace AND tool='provider_incident')<>1 THEN
    RAISE EXCEPTION 'Incident retry was lost or duplicated';
  END IF;
END;
$$;
ROLLBACK;
