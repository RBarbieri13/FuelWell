-- Frees a Coach spend hold that the application knows never reached the provider (a
-- rejected request or a failed fallback model), so its full ceiling stops counting
-- against the shared plan for 24 hours. The caller decides what "never reached" means;
-- this function only guarantees that a hold with a settled usage row is never removed.
--
-- service_role holds only SELECT and INSERT on coach_usage_reservations by design (the
-- ledger is append-only for every client role), so the delete happens inside this
-- definer function instead of through a broader table grant.
CREATE FUNCTION public.coach_release_usage(p_id uuid, p_user uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  hold public.coach_usage_reservations%ROWTYPE;
BEGIN
  SELECT * INTO hold FROM public.coach_usage_reservations WHERE id = p_id AND user_id = p_user;
  IF NOT FOUND THEN RETURN false; END IF;
  -- Same lock order as coach_reserve_usage (member, then plan). coach_settle_usage takes
  -- the plan lock before it writes, so a release and a settle of one hold serialize:
  -- whichever commits first wins, and the other sees a settled row or a missing hold.
  PERFORM 1 FROM public.coach_billing_members WHERE user_id = p_user FOR UPDATE;
  PERFORM 1 FROM public.coach_billing_plans WHERE id = hold.plan_id FOR UPDATE;
  IF EXISTS (SELECT FROM public.coach_usage WHERE reservation_id = p_id) THEN RETURN false; END IF;
  DELETE FROM public.coach_usage_reservations WHERE id = p_id AND user_id = p_user;
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.coach_release_usage(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_release_usage(uuid,uuid) TO service_role;
