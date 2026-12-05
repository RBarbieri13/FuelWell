-- A plan marked as the default enrols each new account, so self-service sign-ups share
-- one rolling allowance and their total spend stays inside that plan's limit.
-- No plan is marked here. An environment opts in by marking one of its plans, and stops
-- enrolling by clearing the mark. Accounts already enrolled elsewhere keep their plan.
ALTER TABLE public.coach_billing_plans
  ADD COLUMN enrols_new_accounts boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX coach_billing_single_default_plan
  ON public.coach_billing_plans ((true)) WHERE enrols_new_accounts;

CREATE FUNCTION public.enrol_coach_default_member() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.coach_billing_members(user_id, plan_id)
    SELECT NEW.id, p.id FROM public.coach_billing_plans p WHERE p.enrols_new_accounts
    ON CONFLICT (user_id) DO NOTHING;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.enrol_coach_default_member() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enrol_coach_default_member AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.enrol_coach_default_member();
