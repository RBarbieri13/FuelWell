-- coach_release_usage (20261203090000) deleted the hold. That erased two things a release
-- must never erase. The per-member requests-per-minute limit counts holds, so every
-- released request vanished from the count and a member whose requests were all released
-- had no limit. And a hold whose settlement could not be priced (coach_settle_usage returns
-- NULL, pauses the plan and keeps the hold for reconciliation) could be released afterwards,
-- which removed the only record of a cost that was incurred.
--
-- A release now marks the hold instead (released_at) and the row stays:
--   * it counts nothing toward spend, and still counts toward the per-minute limit;
--   * a cost recorded for it always wins: a usage row counts at its cost and an unpriced
--     settlement counts at the full ceiling, whether they came before or after the release;
--   * release is refused (false) for a hold that has a usage row, that has an unpriced
--     settlement, that was already released, or that is older than five minutes. A release
--     is only meant for a request the provider refused outright, which is known at once;
--   * a released hold with neither a usage row nor an unpriced mark is removed once it is
--     older than the 24-hour window, by the purge that every reservation already runs.
-- Neither mark is ever cleared, so a hold that was released and later settled shows both.
--
-- The hold keeps its id, so a second reservation with the same id (a retry that reuses
-- its Idempotency-Key) is refused as a duplicate after a release, as after any dispatch.
-- Reusing the row would let one id be reserved and released without limit.
--
-- An unpriced settlement was recorded nowhere, so coach_settle_usage now records it on the
-- hold (unpriced_at). It still runs with the caller's rights, and service_role may not
-- update holds, so the write is in a small definer function that can only set that one
-- mark on the caller-named member's hold. Setting it can only make a hold count more.
--
-- Existing rows: both columns are added without a default, which changes the catalog only,
-- and are NULL for every stored hold, so every stored hold counts exactly as before. The
-- partial index is empty until the first release; building it reads the table once. The
-- block holds ACCESS EXCLUSIVE on the table from ADD COLUMN until it commits, so reads of
-- it wait as well as writes, and every reservation reads it.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  ALTER TABLE public.coach_usage_reservations
    ADD COLUMN IF NOT EXISTS released_at timestamptz,
    ADD COLUMN IF NOT EXISTS unpriced_at timestamptz;
  -- The purge looks for released holds on every reservation.
  CREATE INDEX IF NOT EXISTS coach_holds_released ON public.coach_usage_reservations(created_at)
    WHERE released_at IS NOT NULL;
END $$;

COMMENT ON COLUMN public.coach_usage_reservations.released_at IS
  'Set once by coach_release_usage when the application knows the provider refused the request before any billable work. Never cleared.';
COMMENT ON COLUMN public.coach_usage_reservations.unpriced_at IS
  'Set once by coach_settle_usage when the provider reported billable usage that this hold cannot price. Never cleared.';
COMMENT ON TABLE public.coach_usage_reservations IS
  'Each dispatched attempt has one hold. Its plan, tariff, ceiling and time never change; the only later writes are the marks released_at and unpriced_at, each set at most once. The hold UUID is sent as X-Client-Request-Id. An attempt without a matching coach_usage.reservation_id remains fully reserved until it leaves the rolling 24-hour window, unless coach_release_usage released it: a released hold counts nothing toward spend, still counts toward the per-minute request limit, and is removed after the window. A usage row or unpriced_at outweighs released_at. The record of every other hold remains available for reconciliation. After independently verifying actual provider usage, settle with coach_settle_usage using the original owner and measured token/search counts.';

CREATE OR REPLACE FUNCTION public.coach_mark_unpriced_usage(p_id uuid, p_user uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.coach_usage_reservations SET unpriced_at = clock_timestamp()
    WHERE id = p_id AND user_id = p_user AND unpriced_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.coach_mark_unpriced_usage(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_mark_unpriced_usage(uuid,uuid) TO service_role;

-- Same function as in 20261118090000_coach_paid_usage.sql plus the unpriced mark.
CREATE OR REPLACE FUNCTION public.coach_settle_usage(p_id uuid, p_user uuid, p_input integer, p_output integer, p_search integer)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  hold public.coach_usage_reservations%ROWTYPE;
  cents integer;
  existing public.coach_usage%ROWTYPE;
BEGIN
  IF p_input IS NULL OR p_output IS NULL OR p_search IS NULL OR least(p_input,p_output,p_search) < 0
    THEN RAISE EXCEPTION 'Invalid usage'; END IF;
  SELECT * INTO STRICT hold FROM public.coach_usage_reservations WHERE id = p_id AND user_id = p_user;
  -- Serialize with further reservations even if a provider exceeds its published ceiling.
  PERFORM 1 FROM public.coach_billing_plans WHERE id = hold.plan_id FOR UPDATE;
  cents := ceil((p_input::numeric * hold.input_rate + p_output::numeric * hold.output_rate)/1000000
    + p_search * hold.search_rate);
  IF p_search > 0 AND hold.search_rate = 0 THEN
    -- Cannot price an unexpected billable tool. Preserve the hold for reconciliation.
    UPDATE public.coach_billing_plans SET enabled = false WHERE id = hold.plan_id;
    PERFORM public.coach_mark_unpriced_usage(p_id, p_user);
    RETURN NULL;
  END IF;
  IF cents > hold.reserved_cents THEN
    UPDATE public.coach_billing_plans SET enabled = false WHERE id = hold.plan_id;
  END IF;
  INSERT INTO public.coach_usage(user_id, day, input_tokens, output_tokens, model, cost_usd_cents, reservation_id, web_search_requests)
    VALUES (p_user, (hold.created_at AT TIME ZONE 'UTC')::date, p_input, p_output, hold.model, cents, p_id, p_search)
    ON CONFLICT (reservation_id) DO NOTHING;
  SELECT * INTO STRICT existing FROM public.coach_usage WHERE reservation_id = p_id;
  IF (existing.input_tokens,existing.output_tokens,existing.web_search_requests) IS DISTINCT FROM (p_input,p_output,p_search)
    THEN RAISE EXCEPTION 'Conflicting usage settlement'; END IF;
  RETURN existing.cost_usd_cents;
END; $$;
REVOKE ALL ON FUNCTION public.coach_settle_usage(uuid,uuid,integer,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_settle_usage(uuid,uuid,integer,integer,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.coach_release_usage(p_id uuid, p_user uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  hold_plan uuid;
BEGIN
  SELECT plan_id INTO hold_plan FROM public.coach_usage_reservations WHERE id = p_id AND user_id = p_user;
  IF NOT FOUND THEN RETURN false; END IF;
  -- Same lock order as coach_reserve_usage (member, then plan). coach_settle_usage takes
  -- the plan lock before it writes, so a release and a settle of one hold serialize, and
  -- the conditions below are read after the lock: a settlement that committed first is seen.
  PERFORM 1 FROM public.coach_billing_members WHERE user_id = p_user FOR UPDATE;
  PERFORM 1 FROM public.coach_billing_plans WHERE id = hold_plan FOR UPDATE;
  UPDATE public.coach_usage_reservations h SET released_at = clock_timestamp()
    WHERE h.id = p_id AND h.user_id = p_user AND h.released_at IS NULL AND h.unpriced_at IS NULL
      AND h.created_at >= clock_timestamp() - interval '5 minutes'
      AND NOT EXISTS (SELECT FROM public.coach_usage u WHERE u.reservation_id = h.id);
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.coach_release_usage(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_release_usage(uuid,uuid) TO service_role;

-- Same function as in 20261203100200_purge_detached_coach_spend.sql plus the last delete.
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
  -- A released hold with a usage row or an unpriced mark is a spend record and stays.
  DELETE FROM public.coach_usage_reservations WHERE id IN (
    SELECT h.id FROM public.coach_usage_reservations h
      WHERE h.released_at IS NOT NULL AND h.unpriced_at IS NULL AND h.created_at < cutoff
        AND NOT EXISTS (SELECT FROM public.coach_usage u WHERE u.reservation_id = h.id)
      ORDER BY h.created_at LIMIT 50 FOR UPDATE OF h SKIP LOCKED);
EXCEPTION WHEN OTHERS THEN
  -- Housekeeping must never turn a reservation that would succeed into an error.
  RAISE WARNING 'Detached Coach spend was not purged: %', SQLERRM;
END; $$;
REVOKE ALL ON FUNCTION public.coach_purge_detached_usage() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_purge_detached_usage() TO service_role;

-- Same function as in 20261203100200_purge_detached_coach_spend.sql except for what a
-- released hold counts toward spend.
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

  -- Incomplete/ambiguous calls retain their full ceiling. A released hold counts nothing
  -- unless a cost or an unpriceable settlement was recorded for it afterwards. A single
  -- snapshot avoids double counting during settlement.
  WITH charges AS (
    SELECT h.user_id, h.plan_id, coalesce(u.cost_usd_cents,
        CASE WHEN h.released_at IS NULL OR h.unpriced_at IS NOT NULL THEN h.reserved_cents ELSE 0 END) AS cents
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
  -- Released holds stay in this count: releasing must not buy another request this minute.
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
