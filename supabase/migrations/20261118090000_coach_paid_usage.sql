-- No default entitlements or prices. Provision eligible members, their shared rolling
-- allowance and the provider's contractual rates and maximum billable input per call.
CREATE TABLE public.coach_billing_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rolling_limit_cents integer NOT NULL CHECK (rolling_limit_cents > 0),
  member_requests_per_minute integer NOT NULL CHECK (member_requests_per_minute > 0),
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE public.coach_billing_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.coach_billing_plans
);
CREATE INDEX coach_billing_members_plan ON public.coach_billing_members(plan_id);
CREATE TABLE public.coach_provider_rates (
  model text PRIMARY KEY,
  -- Use upper-tier/input-cache rates where pricing varies by context or token type.
  max_billable_input_tokens integer NOT NULL CHECK (max_billable_input_tokens > 0),
  input_cents_per_million numeric(12,4) NOT NULL CHECK (input_cents_per_million > 0 AND input_cents_per_million < 'Infinity'::numeric),
  output_cents_per_million numeric(12,4) NOT NULL CHECK (output_cents_per_million > 0 AND output_cents_per_million < 'Infinity'::numeric),
  web_search_cents numeric(12,4) CHECK (web_search_cents > 0 AND web_search_cents < 'Infinity'::numeric)
);
CREATE TABLE public.coach_usage_reservations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.coach_billing_plans,
  operation text NOT NULL CHECK (operation IN ('chat','photo','preflight')),
  model text NOT NULL,
  reserved_cents integer NOT NULL CHECK (reserved_cents > 0),
  input_rate numeric(12,4) NOT NULL,
  output_rate numeric(12,4) NOT NULL,
  search_rate numeric(12,4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX coach_holds_plan_time ON public.coach_usage_reservations(plan_id, created_at);
CREATE INDEX coach_holds_member_time ON public.coach_usage_reservations(user_id, created_at);
ALTER TABLE public.coach_usage ADD COLUMN reservation_id uuid UNIQUE REFERENCES public.coach_usage_reservations ON DELETE CASCADE;
ALTER TABLE public.coach_usage ADD COLUMN web_search_requests integer NOT NULL DEFAULT 0;
-- Preserve pre-migration history, but reject malformed future records.
ALTER TABLE public.coach_usage ADD CONSTRAINT coach_usage_valid_amounts
  CHECK (input_tokens >= 0 AND output_tokens >= 0 AND cost_usd_cents >= 0 AND web_search_requests >= 0) NOT VALID;
DROP POLICY IF EXISTS "Users manage own coach usage" ON public.coach_usage;
DROP POLICY IF EXISTS "Users manage own coach audit" ON public.coach_audit;
CREATE POLICY "Readers see their own Coach usage" ON public.coach_usage FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Readers see their own Coach audit" ON public.coach_audit FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.coach_usage, public.coach_audit FROM PUBLIC, anon, authenticated, service_role;
-- Anonymous release probes request limit=0 against these tables. RLS grants no
-- rows to anon, while authenticated owners retain their export/read access.
GRANT SELECT ON public.coach_usage, public.coach_audit TO anon, authenticated;
GRANT SELECT, INSERT ON public.coach_usage, public.coach_audit TO service_role;

ALTER TABLE public.coach_billing_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_billing_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_provider_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_usage_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coach_billing_plans, public.coach_billing_members, public.coach_provider_rates,
  public.coach_usage_reservations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coach_billing_plans, public.coach_billing_members,
  public.coach_provider_rates TO service_role;
REVOKE ALL ON public.coach_usage_reservations FROM service_role;
GRANT SELECT, INSERT ON public.coach_usage_reservations TO service_role;

CREATE FUNCTION public.coach_reserve_usage(p_id uuid, p_user uuid, p_operation text, p_model text,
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

CREATE FUNCTION public.coach_settle_usage(p_id uuid, p_user uuid, p_input integer, p_output integer, p_search integer)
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
REVOKE ALL ON FUNCTION public.coach_reserve_usage(uuid,uuid,text,text,integer,integer,integer),
  public.coach_settle_usage(uuid,uuid,integer,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_reserve_usage(uuid,uuid,text,text,integer,integer,integer),
  public.coach_settle_usage(uuid,uuid,integer,integer,integer) TO service_role;

COMMENT ON TABLE public.coach_usage_reservations IS
  'Each dispatched attempt has one immutable hold. The hold UUID is sent as X-Client-Request-Id. An attempt without a matching coach_usage.reservation_id remains fully reserved until it leaves the rolling 24-hour window. Its record remains available for reconciliation. After independently verifying actual provider usage, settle with coach_settle_usage using the original owner and measured token/search counts.';
