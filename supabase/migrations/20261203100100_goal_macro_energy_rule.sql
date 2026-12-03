-- Signed-in users can write goal_plans and profiles directly, so the rule the app applies
-- to a goal plan (src/lib/goal-target-policy.ts) is enforced here too: the energy in the
-- macros, at 4, 4 and 9 kcal per gram of protein, carbs and fat, may differ from the
-- calorie target by at most 0.7 of the larger of the two. The app tests
-- abs(energy - calories) / max(energy, calories) > 0.7; the same test is written below
-- without the division. A missing or non-numeric value leaves this rule satisfied, and
-- the limit rules from 20261120000100 decide. The names sort after *_target_limits, so a
-- write that breaks both is reported by the limit rule, as in the app.
--
-- NOT VALID: stored rows are not scanned, so this cannot fail on existing data and
-- changes no row. A stored row that breaks the rule is checked the next time it is
-- updated, whichever column the update touches, and that update fails until its targets
-- are corrected. Run the audit queries first; validation is a later owner step:
--   ALTER TABLE public.goal_plans VALIDATE CONSTRAINT goal_plans_target_macro_energy;
--   ALTER TABLE public.profiles VALIDATE CONSTRAINT profiles_target_macro_energy;
--
-- Audit queries for existing violations (read-only):
--   SELECT id, user_id, macro_targets FROM public.goal_plans
--     WHERE jsonb_typeof(macro_targets->'calories') = 'number' AND jsonb_typeof(macro_targets->'protein') = 'number'
--       AND jsonb_typeof(macro_targets->'carbs') = 'number' AND jsonb_typeof(macro_targets->'fat') = 'number'
--       AND abs((macro_targets->>'protein')::numeric * 4 + (macro_targets->>'carbs')::numeric * 4
--             + (macro_targets->>'fat')::numeric * 9 - (macro_targets->>'calories')::numeric)
--         > 0.7 * greatest((macro_targets->>'protein')::numeric * 4 + (macro_targets->>'carbs')::numeric * 4
--             + (macro_targets->>'fat')::numeric * 9, (macro_targets->>'calories')::numeric);
--   SELECT id, calorie_target, protein_target, carbs_target, fat_target FROM public.profiles
--     WHERE abs(protein_target::numeric * 4 + carbs_target::numeric * 4 + fat_target::numeric * 9 - calorie_target)
--         > 0.7 * greatest(protein_target::numeric * 4 + carbs_target::numeric * 4 + fat_target::numeric * 9, calorie_target);
DO $$
BEGIN
  -- Adding a check without a scan needs each table only for an instant, but would queue
  -- behind a long transaction and block the table meanwhile. Give up instead; a re-run is safe.
  PERFORM set_config('lock_timeout', '5s', true);

  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.goal_plans'::regclass AND conname='goal_plans_target_macro_energy') THEN
    ALTER TABLE public.goal_plans ADD CONSTRAINT goal_plans_target_macro_energy CHECK (
      CASE WHEN jsonb_typeof(macro_targets->'calories') = 'number' AND jsonb_typeof(macro_targets->'protein') = 'number'
          AND jsonb_typeof(macro_targets->'carbs') = 'number' AND jsonb_typeof(macro_targets->'fat') = 'number'
        THEN abs((macro_targets->>'protein')::numeric * 4 + (macro_targets->>'carbs')::numeric * 4
              + (macro_targets->>'fat')::numeric * 9 - (macro_targets->>'calories')::numeric)
          <= 0.7 * greatest((macro_targets->>'protein')::numeric * 4 + (macro_targets->>'carbs')::numeric * 4
              + (macro_targets->>'fat')::numeric * 9, (macro_targets->>'calories')::numeric)
      END
    ) NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.profiles'::regclass AND conname='profiles_target_macro_energy') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_target_macro_energy CHECK (
      abs(protein_target::numeric * 4 + carbs_target::numeric * 4 + fat_target::numeric * 9 - calorie_target)
        <= 0.7 * greatest(protein_target::numeric * 4 + carbs_target::numeric * 4 + fat_target::numeric * 9, calorie_target)
    ) NOT VALID;
  END IF;
END $$;
