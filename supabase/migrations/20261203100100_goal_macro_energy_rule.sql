-- Signed-in users can write goal_plans and profiles directly, so the rule the app applies
-- to a goal plan (src/lib/goal-target-policy.ts) is enforced here too: the energy in the
-- macros, at 4, 4 and 9 kcal per gram of protein, carbs and fat, may differ from the
-- calorie target by at most 0.7 of the larger of the two. The app tests
-- abs(energy - calories) / max(energy, calories) > 0.7; the same test is written below
-- without the division. On goal_plans a missing or non-numeric value leaves this rule
-- satisfied, and the limit rule from 20261120000100 refuses it.
--
-- On profiles a target may be NULL, the limit rule accepts NULL, and the app reads a NULL
-- target as its default (DEFAULT_TARGETS in src/lib/fuelwell-data.ts: 2000 kcal, 150 g
-- protein, 250 g carbs, 65 g fat). A NULL target is therefore judged as that default, so
-- leaving one target out does not carry a contradictory set past the rule. The defaults
-- are consistent with each other, so a row with no targets at all is accepted.
--
-- The rule is a trigger, not a CHECK. A CHECK is evaluated on every update of a row, so a
-- row stored before the rule that breaks it could no longer be edited in any column. The
-- trigger looks only at writes that set the targets:
--   an INSERT is refused when its targets break the rule;
--   an UPDATE that changes a target is refused when the new targets break the rule,
--     whether or not the stored ones already did;
--   an UPDATE that leaves the targets as they are is not checked, so a stored row that
--     breaks the rule keeps accepting edits to its other columns until its targets are
--     next saved, and a save with consistent targets repairs it.
-- The refusal reads like the CHECK it replaces: SQLSTATE 23514 with the constraint name
-- goal_plans_target_macro_energy or profiles_target_macro_energy.
--
-- AFTER, not BEFORE, for two reasons. The row's CHECK constraints have run by then, so a
-- write that breaks the limit rule and this one is reported by the limit rule, as in the
-- app. And save_goal_with_history and the Coach goal tool write with INSERT ... ON
-- CONFLICT DO UPDATE: a BEFORE INSERT trigger sees the proposed row before the conflict
-- is found and would refuse a save that leaves a stored plan's targets unchanged.
--
-- Stored rows are not read and no row changes. Before applying, run the audit queries to
-- learn how many stored rows break the rule; any count is safe to apply over. There is no
-- later validation step.
--
-- Audit queries for existing violations (read-only):
--   SELECT id, user_id, macro_targets FROM public.goal_plans
--     WHERE jsonb_typeof(macro_targets->'calories') = 'number' AND jsonb_typeof(macro_targets->'protein') = 'number'
--       AND jsonb_typeof(macro_targets->'carbs') = 'number' AND jsonb_typeof(macro_targets->'fat') = 'number'
--       AND abs((macro_targets->>'protein')::numeric * 4 + (macro_targets->>'carbs')::numeric * 4
--             + (macro_targets->>'fat')::numeric * 9 - (macro_targets->>'calories')::numeric)
--         > 0.7 * greatest((macro_targets->>'protein')::numeric * 4 + (macro_targets->>'carbs')::numeric * 4
--             + (macro_targets->>'fat')::numeric * 9, (macro_targets->>'calories')::numeric);
--   SELECT id, calorie_target, protein_target, carbs_target, fat_target FROM public.profiles p
--     CROSS JOIN LATERAL (SELECT coalesce(p.calorie_target, 2000)::numeric AS calories, coalesce(p.protein_target, 150)::numeric * 4
--       + coalesce(p.carbs_target, 250)::numeric * 4 + coalesce(p.fat_target, 65)::numeric * 9 AS energy) filled
--     WHERE abs(filled.energy - filled.calories) > 0.7 * greatest(filled.energy, filled.calories);
CREATE OR REPLACE FUNCTION public.enforce_goal_plan_macro_energy() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.macro_targets IS NOT DISTINCT FROM OLD.macro_targets THEN RETURN NULL; END IF;
  IF NOT (
    CASE WHEN jsonb_typeof(NEW.macro_targets->'calories') = 'number' AND jsonb_typeof(NEW.macro_targets->'protein') = 'number'
        AND jsonb_typeof(NEW.macro_targets->'carbs') = 'number' AND jsonb_typeof(NEW.macro_targets->'fat') = 'number'
      THEN abs((NEW.macro_targets->>'protein')::numeric * 4 + (NEW.macro_targets->>'carbs')::numeric * 4
            + (NEW.macro_targets->>'fat')::numeric * 9 - (NEW.macro_targets->>'calories')::numeric)
        <= 0.7 * greatest((NEW.macro_targets->>'protein')::numeric * 4 + (NEW.macro_targets->>'carbs')::numeric * 4
            + (NEW.macro_targets->>'fat')::numeric * 9, (NEW.macro_targets->>'calories')::numeric)
    END
  ) THEN
    RAISE EXCEPTION 'new row for relation "goal_plans" violates check constraint "goal_plans_target_macro_energy"'
      USING ERRCODE = '23514', SCHEMA = 'public', TABLE = 'goal_plans', CONSTRAINT = 'goal_plans_target_macro_energy';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_profile_macro_energy() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  calorie_target numeric := coalesce(NEW.calorie_target, 2000);
  protein_target numeric := coalesce(NEW.protein_target, 150);
  carbs_target numeric := coalesce(NEW.carbs_target, 250);
  fat_target numeric := coalesce(NEW.fat_target, 65);
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.calorie_target, NEW.protein_target, NEW.carbs_target, NEW.fat_target)
      IS NOT DISTINCT FROM (OLD.calorie_target, OLD.protein_target, OLD.carbs_target, OLD.fat_target) THEN
    RETURN NULL;
  END IF;
  IF NOT (
    abs(protein_target::numeric * 4 + carbs_target::numeric * 4 + fat_target::numeric * 9 - calorie_target)
      <= 0.7 * greatest(protein_target::numeric * 4 + carbs_target::numeric * 4 + fat_target::numeric * 9, calorie_target)
  ) THEN
    RAISE EXCEPTION 'new row for relation "profiles" violates check constraint "profiles_target_macro_energy"'
      USING ERRCODE = '23514', SCHEMA = 'public', TABLE = 'profiles', CONSTRAINT = 'profiles_target_macro_energy';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_goal_plan_macro_energy(), public.enforce_profile_macro_energy() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  -- Creating a trigger blocks writes to its table, not reads, and only for an instant, but
  -- it would queue behind a long transaction and hold up every later write meanwhile.
  -- Give up instead; a re-run is safe.
  PERFORM set_config('lock_timeout', '5s', true);
  CREATE OR REPLACE TRIGGER goal_plans_target_macro_energy AFTER INSERT OR UPDATE ON public.goal_plans
    FOR EACH ROW EXECUTE FUNCTION public.enforce_goal_plan_macro_energy();
  CREATE OR REPLACE TRIGGER profiles_target_macro_energy AFTER INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_macro_energy();
END $$;
