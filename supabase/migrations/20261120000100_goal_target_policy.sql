-- Enforce the existing application bounds on subsequent writes. Historical rows
-- stay intact for owner review before these constraints are validated on staging.
ALTER TABLE public.profiles ADD CONSTRAINT profiles_target_limits CHECK (
  calorie_target BETWEEN 1200 AND 7000 AND protein_target BETWEEN 40 AND 400 AND
  carbs_target BETWEEN 40 AND 800 AND fat_target BETWEEN 20 AND 250
) NOT VALID;

ALTER TABLE public.goal_plans ADD CONSTRAINT goal_plans_target_limits CHECK (
  calorie_floor BETWEEN 1200 AND 5000 AND calorie_ceiling BETWEEN calorie_floor AND 7000 AND
  (target_weight_kg IS NULL OR target_weight_kg BETWEEN 35 AND 300) AND
  (weekly_rate_kg IS NULL OR weekly_rate_kg BETWEEN 0 AND 1.5) AND
  (jsonb_typeof(macro_targets->'calories') = 'number' AND
    (macro_targets->>'calories')::numeric BETWEEN calorie_floor AND calorie_ceiling AND
    jsonb_typeof(macro_targets->'protein') = 'number' AND (macro_targets->>'protein')::numeric BETWEEN 40 AND 400 AND
    jsonb_typeof(macro_targets->'carbs') = 'number' AND (macro_targets->>'carbs')::numeric BETWEEN 40 AND 800 AND
    jsonb_typeof(macro_targets->'fat') = 'number' AND (macro_targets->>'fat')::numeric BETWEEN 20 AND 250) IS TRUE
) NOT VALID;

ALTER TABLE public.meal_items ADD COLUMN nutrition_source text CHECK (
  nutrition_source IN ('manual','food_database','restaurant_database','barcode_sample','photo_estimate','description_estimate','generated_food_estimate','generated_recipe_estimate','recipe_database')
);
COMMENT ON COLUMN public.meal_items.nutrition_source IS 'Original nutrition source. NULL means unrecorded on this item.';

-- Older events keep their existing unique event ID. A single request ID groups
-- new events including those inserted inside the atomic confirmation RPC.
ALTER TABLE public.coach_audit ADD COLUMN correlation_id uuid;
ALTER TABLE public.coach_audit ALTER COLUMN correlation_id SET DEFAULT
  coalesce((nullif(current_setting('request.headers', true),'')::jsonb->>'x-fuelwell-correlation-id')::uuid,gen_random_uuid());
COMMENT ON TABLE public.coach_audit IS
  'Owners can read their activity. Service writes append events. Rows remain for the life of the account and cascade on authorized account deletion.';
