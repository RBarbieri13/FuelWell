-- Ephemeral keyed network counters. Only the server, after authenticating a
-- photo request, can call this routine. No raw address is stored.
CREATE TABLE public.coach_photo_network_windows (
  network text PRIMARY KEY,
  starts_at timestamptz NOT NULL,
  requests integer NOT NULL CHECK (requests > 0)
);
CREATE INDEX coach_photo_network_window_age ON public.coach_photo_network_windows(starts_at);
ALTER TABLE public.coach_photo_network_windows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coach_photo_network_windows FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION public.coach_check_photo_network(p_user uuid, p_network text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  allowed_requests integer;
  start_time timestamptz := clock_timestamp();
BEGIN
  IF p_network IS NULL OR p_network !~ '^[0-9a-f]{64}$' THEN RETURN 'unavailable'; END IF;
  SELECT p.member_requests_per_minute INTO allowed_requests
    FROM public.coach_billing_plans p JOIN public.coach_billing_members m ON m.plan_id=p.id
    WHERE m.user_id=p_user AND p.enabled;
  IF NOT FOUND THEN RETURN 'ineligible'; END IF;
  DELETE FROM public.coach_photo_network_windows WHERE starts_at < start_time - interval '2 minutes';
  INSERT INTO public.coach_photo_network_windows AS w(network,starts_at,requests) VALUES(p_network,start_time,1)
    ON CONFLICT(network) DO UPDATE SET
      starts_at=CASE WHEN w.starts_at <= start_time - interval '1 minute' THEN start_time ELSE w.starts_at END,
      requests=CASE WHEN w.starts_at <= start_time - interval '1 minute' THEN 1 ELSE w.requests+1 END
    WHERE w.starts_at <= start_time - interval '1 minute' OR w.requests < allowed_requests;
  IF NOT FOUND THEN RETURN 'rate'; END IF;
  RETURN 'allowed';
END; $$;
REVOKE ALL ON FUNCTION public.coach_check_photo_network(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_check_photo_network(uuid,text) TO service_role;
