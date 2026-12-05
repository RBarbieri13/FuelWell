import { normalizeAllergies } from "@/lib/profile-preferences";

export interface FoodRulesChange {
  /** Comma-separated, as the Targets text field holds it. */
  allergies?: string;
  dietaryPreference?: string;
}

/**
 * One food-rule change written the same way from Targets and from Units and
 * food (SHL-07): the profile columns, the preferences mirror every suggestion
 * reads, and the form value both sections show. Allergies are a hard rule, so
 * they always land in all three.
 */
export function foodRulesUpdate(change: FoodRulesChange) {
  const columns: { allergies?: string[]; dietary_preference?: string } = {};
  const preferences: { allergies?: string[] } = {};
  const inputs: FoodRulesChange = {};

  if (change.allergies !== undefined) {
    const list = normalizeAllergies(change.allergies.split(",").map((item) => item.trim()));
    columns.allergies = list;
    preferences.allergies = list;
    inputs.allergies = list.join(", ");
  }
  if (change.dietaryPreference !== undefined) {
    columns.dietary_preference = change.dietaryPreference;
    inputs.dietaryPreference = change.dietaryPreference;
  }
  return { columns, preferences, inputs };
}
