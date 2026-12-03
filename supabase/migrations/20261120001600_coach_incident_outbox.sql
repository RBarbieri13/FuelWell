-- Operational provider incidents are recoverable. Domain receipts and audit
-- rows for user actions remain part of their committing transaction.
CREATE TABLE public.coach_incident_outbox(
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  correlation_id uuid NOT NULL,
  incident jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.coach_incident_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coach_incident_outbox FROM PUBLIC,anon,authenticated;
CREATE INDEX coach_incident_outbox_oldest ON public.coach_incident_outbox(created_at);

CREATE FUNCTION public.flush_coach_incidents() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE event public.coach_incident_outbox%ROWTYPE;
BEGIN
  IF pg_trigger_depth()>1 THEN RETURN NULL; END IF;
  FOR event IN SELECT * FROM public.coach_incident_outbox ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED LOOP
    BEGIN
      INSERT INTO public.coach_audit(id,user_id,tool,correlation_id,args_jsonb,result_summary,ts)
        VALUES(event.id,event.user_id,'provider_incident',event.correlation_id,event.incident,
          'provider_error:'||(event.incident->>'failureClass'),event.created_at)
        ON CONFLICT(id) DO NOTHING;
      DELETE FROM public.coach_incident_outbox WHERE id=event.id;
    EXCEPTION WHEN OTHERS THEN
      -- The queue row remains available for retry on the next audit write.
      NULL;
    END;
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.flush_coach_incidents() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER deliver_queued_incident AFTER INSERT ON public.coach_incident_outbox
  FOR EACH STATEMENT EXECUTE FUNCTION public.flush_coach_incidents();
CREATE TRIGGER retry_queued_incidents AFTER INSERT ON public.coach_audit
  FOR EACH STATEMENT EXECUTE FUNCTION public.flush_coach_incidents();

CREATE FUNCTION public.queue_coach_incident(p_owner uuid,p_trace uuid,p_incident jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  INSERT INTO public.coach_incident_outbox(id,user_id,correlation_id,incident)
    VALUES(p_trace,p_owner,p_trace,jsonb_strip_nulls(jsonb_build_object(
      'provider',p_incident->'provider','operation','coach_turn','failureClass',p_incident->'failureClass',
      'occurredAt',p_incident->'occurredAt','retryable',p_incident->'retryable','statusCode',p_incident->'statusCode','model',p_incident->'model')))
    ON CONFLICT(id) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION public.queue_coach_incident(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.queue_coach_incident(uuid,uuid,jsonb) TO service_role;
