import type { MacroTargets } from "@/lib/fuelwell-data";

// A profile's daily targets carry no floor or ceiling, so those two are null there.
export type GoalTargets = MacroTargets & { calorieFloor: number | null; calorieCeiling: number | null };

// The four thresholds below decide which goal changes need the user's explicit
// confirmation. Every number is provisional, pending the owner's approval of
// health target limits.

// Provisional: a calorie target change larger than this share of the stored target is high-impact.
export const CALORIE_CHANGE_SHARE = 0.1;
// Provisional: so is one larger than this many kcal; the smaller of the two applies.
export const CALORIE_CHANGE_KCAL = 250;
// Provisional: lowering the calorie target to below this many kcal is always high-impact.
export const LOW_CALORIE_TARGET_KCAL = 1500;
// Provisional: a protein, carb or fat target change larger than this share is high-impact.
export const MACRO_CHANGE_SHARE = 0.25;

export type GoalChangeImpact = {
  requiresConfirmation: boolean;
  reasons: string[];
  changes: string[];
  summary: string;
};

export function dailyTargets(macros: MacroTargets): GoalTargets {
  return {
    calories: macros.calories, protein: macros.protein, carbs: macros.carbs, fat: macros.fat,
    calorieFloor: null, calorieCeiling: null,
  };
}

export function planTargets(plan: { macroTargets: MacroTargets; calorieFloor: number; calorieCeiling: number }): GoalTargets {
  return { ...dailyTargets(plan.macroTargets), calorieFloor: plan.calorieFloor, calorieCeiling: plan.calorieCeiling };
}

const FIELDS = [
  ["calories", "Daily calories", "kcal"], ["protein", "Protein", "g"], ["carbs", "Carbs", "g"], ["fat", "Fat", "g"],
  ["calorieFloor", "Calorie floor", "kcal"], ["calorieCeiling", "Calorie ceiling", "kcal"],
] as const;

function amount(value: number | null, unit: string) {
  return value === null ? "none" : `${value.toLocaleString("en-US")} ${unit}`;
}

// A first plan (no stored targets) never needs confirmation: there is nothing to change from.
export function assessGoalChange(previous: GoalTargets | null, proposed: GoalTargets): GoalChangeImpact {
  const changes = FIELDS.flatMap(([key, label, unit]) => {
    if (!previous) return proposed[key] === null ? [] : [`${label}: ${amount(proposed[key], unit)}`];
    return previous[key] === proposed[key] ? [] : [`${label}: ${amount(previous[key], unit)} to ${amount(proposed[key], unit)}`];
  });
  const reasons: string[] = [];
  if (previous) {
    const calorieLimit = Math.min(previous.calories * CALORIE_CHANGE_SHARE, CALORIE_CHANGE_KCAL);
    if (Math.abs(proposed.calories - previous.calories) > calorieLimit) reasons.push("calorie target change");
    if (proposed.calories < previous.calories && proposed.calories < LOW_CALORIE_TARGET_KCAL) {
      reasons.push("calorie target lowered below " + LOW_CALORIE_TARGET_KCAL + " kcal");
    }
    for (const macro of ["protein", "carbs", "fat"] as const) {
      if (Math.abs(proposed[macro] - previous[macro]) > previous[macro] * MACRO_CHANGE_SHARE) reasons.push(macro + " target change");
    }
    if (previous.calorieFloor !== null) {
      if (proposed.calorieFloor === null) reasons.push("calorie floor removed");
      else if (proposed.calorieFloor < previous.calorieFloor) reasons.push("calorie floor lowered");
    }
    if (previous.calorieCeiling !== null && proposed.calorieCeiling === null) reasons.push("calorie ceiling removed");
  }
  return {
    requiresConfirmation: reasons.length > 0,
    reasons,
    changes,
    summary: changes.length ? changes.join(". ") + "." : "No target changes.",
  };
}
