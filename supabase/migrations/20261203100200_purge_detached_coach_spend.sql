-- 20261203090100 keeps a deleted member's Coach spend, without the user id, so the shared
-- plan's rolling 24-hour total cannot drop. Those records matter only inside that window
-- and nothing removed them afterwards. No scheduler is assumed: every reservation now
-- removes a small batch of them first, so they are gone soon after they leave the window
-- for as long as anyone uses Coach.
--
-- Removed: holds with no user older than 24 hours (their settled usage rows follow by
-- cascade), and usage rows with no user and no hold older than 24 hours, by the same
-- expression 20261203090100 uses. Rows with a user id are never matched, and a row inside
-- the window is never matched, so no allowance changes. An unsettled hold removed here can
-- no longer be reconciled against the provider; its owner was already deleted, so
-- coach_settle_usage could not have settled it either.
--
-- service_role holds no DELETE on either table by design, and coach_reserve_usage runs
-- with the caller's rights, so the delete lives in this definer function. All it can
-- remove is what is described above. SKIP LOCKED keeps concurrent reservations from
-- waiting on each other, and 50 rows of each kind per call keeps a reservation cheap.
CREATE OR REPLACE FUNCTION public.coach_purge_detached_usage()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cutoff timestamptz := clock_timestamp() - interval '24 hours';
BEGIN
  DELETE FROM public.coach_usage_reservations WHERE id IN (
    SELECT id FROM public.coach_usage_reservations
      WHERE user_id IS NULL AND created_at < cutoff
      ORDER BY created_at LIMIT 50 FOR UPDATE SKIP LOCKED);
  DELETE FROM public.coach_usage WHERE id IN (
    SELECT id FROM public.coach_usage
      WHERE user_id IS NULL AND reservation_id IS NULL
        AND coalesce(created_at, (day + 1)::timestamp AT TIME ZONE 'UTC') < cutoff
      LIMIT 50 FOR UPDATE SKIP LOCKED);
EXCEPTION WHEN OTHERS THEN
  -- Housekeeping must never turn a reservation that would succeed into an error.
  RAISE WARNING 'Detached Coach spend was not purged: %', SQLERRM;
END; $$;
REVOKE ALL ON FUNCTION public.coach_purge_detached_usage() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_purge_detached_usage() TO service_role;

-- Same function as in 20261118090000_coach_paid_usage.sql plus the first statement.
CREATE OR REPLACE FUNCTION public.coach_reserve_usage(p_id uuid, p_user uuid, p_operation text, p_model text,
  p_output_limit integer, p_search_limit integer, p_member_cap integer)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  plan public.coach_billing_plans%ROWTYPE;
  tariff public.coach_provider_rates%ROWTYPE;
  ceiling_cents integer;
  since_time timestamptz;
  member_spent bigint;
  plan_spent bigint;
  recent_calls bigint;
BEGIN
  PERFORM public.coach_purge_detached_usage();
  IF p_member_cap IS NULL OR p_member_cap <= 0 OR p_output_limit IS NULL OR p_output_limit <= 0
     OR p_search_limit IS NULL OR p_search_limit < 0 THEN RETURN 'unavailable'; END IF;

  -- Same member or same plan always serializes. Acquire membership first to keep the
  -- mapping stable until the reservation commits, including during reprovisioning.
  PERFORM 1 FROM public.coach_billing_members WHERE user_id = p_user FOR UPDATE;
  SELECT p.* INTO plan FROM public.coach_billing_plans p JOIN public.coach_billing_members m
    ON m.plan_id = p.id WHERE m.user_id = p_user FOR UPDATE OF p;
  IF NOT FOUND OR NOT plan.enabled THEN RETURN 'ineligible'; END IF;
  SELECT * INTO tariff FROM public.coach_provider_rates WHERE model = p_model;
  IF NOT FOUND OR (p_search_limit > 0 AND tariff.web_search_cents IS NULL) THEN RETURN 'unavailable'; END IF;
  ceiling_cents := ceil((tariff.max_billable_input_tokens::numeric * tariff.input_cents_per_million
    + p_output_limit::numeric * tariff.output_cents_per_million) / 1000000
    + p_search_limit * coalesce(tariff.web_search_cents, 0));
  since_time := clock_timestamp() - interval '24 hours';

  -- Incomplete/ambiguous calls retain their full ceiling. Settlement and reservation
  -- are append-only. A single snapshot avoids double counting during settlement.
  WITH charges AS (
    SELECT h.user_id, h.plan_id, coalesce(u.cost_usd_cents, h.reserved_cents) AS cents
      FROM public.coach_usage_reservations h LEFT JOIN public.coach_usage u ON u.reservation_id = h.id
      WHERE h.created_at >= since_time AND (h.plan_id = plan.id OR h.user_id = p_user)
    UNION ALL
    SELECT u.user_id, m.plan_id, greatest(0, u.cost_usd_cents)
      FROM public.coach_usage u LEFT JOIN public.coach_billing_members m ON m.user_id = u.user_id
      WHERE u.reservation_id IS NULL AND coalesce(u.created_at, (u.day + 1)::timestamp AT TIME ZONE 'UTC') >= since_time
        AND (m.plan_id = plan.id OR u.user_id = p_user)
  )
  SELECT coalesce(sum(cents) FILTER (WHERE user_id = p_user),0),
         coalesce(sum(cents) FILTER (WHERE plan_id = plan.id),0)
    INTO member_spent, plan_spent FROM charges;
  IF member_spent + ceiling_cents > p_member_cap OR plan_spent + ceiling_cents > plan.rolling_limit_cents
    THEN RETURN 'budget'; END IF;
  SELECT count(*) INTO recent_calls FROM public.coach_usage_reservations
    WHERE user_id = p_user AND created_at >= clock_timestamp() - interval '1 minute';
  IF recent_calls >= plan.member_requests_per_minute THEN RETURN 'rate'; END IF;
  INSERT INTO public.coach_usage_reservations(id, user_id, plan_id, operation, model, reserved_cents,
    input_rate, output_rate, search_rate)
    VALUES (p_id, p_user, plan.id, p_operation, p_model, ceiling_cents,
      tariff.input_cents_per_million, tariff.output_cents_per_million, coalesce(tariff.web_search_cents,0));
  RETURN 'reserved';
END; $$;
REVOKE ALL ON FUNCTION public.coach_reserve_usage(uuid,uuid,text,text,integer,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_reserve_usage(uuid,uuid,text,text,integer,integer,integer) TO service_role;
