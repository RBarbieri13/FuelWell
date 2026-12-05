import {
  formatMealType,
  remaining,
  sumMealItems,
  type MacroTargets,
  type MacroTotals,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";

export const MEAL_ORDER: readonly MealType[] = ["breakfast", "lunch", "dinner", "snack"];
export const MAIN_MEALS: readonly MealType[] = ["breakfast", "lunch", "dinner"];

/** Breakfast to snack, then by time logged, so an undone delete lands back in its slot. */
export function sortMealsBySlot(meals: MealRecord[]): MealRecord[] {
  return meals
    .map((meal, index) => ({ meal, index }))
    .sort(
      (a, b) =>
        MEAL_ORDER.indexOf(a.meal.mealType) - MEAL_ORDER.indexOf(b.meal.mealType) ||
        a.meal.loggedAt.localeCompare(b.meal.loggedAt) ||
        a.index - b.index
    )
    .map(({ meal }) => meal);
}

export type MealShare = MacroTotals & {
  /** Meal calories as a whole percentage of the day's calorie target. */
  percent: number;
  /** Bar width as a percentage of the track, capped at 100. */
  width: number;
  /** Protein, carbs and fat as shares of the meal's macro energy, summing to 100. */
  split: { protein: number; carbs: number; fat: number };
};

export function mealShare(meal: MealRecord, targets: MacroTargets): MealShare {
  const totals = sumMealItems(meal.items);
  const percent = targets.calories > 0 ? Math.round((totals.calories / targets.calories) * 100) : 0;
  const energy = totals.protein * 4 + totals.carbs * 4 + totals.fat * 9;
  const protein = energy > 0 ? (totals.protein * 4 * 100) / energy : 0;
  const carbs = energy > 0 ? (totals.carbs * 4 * 100) / energy : 0;
  const fat = energy > 0 ? 100 - protein - carbs : 0;
  return {
    ...totals,
    percent,
    width: targets.calories > 0 ? Math.min(100, (totals.calories / targets.calories) * 100) : 0,
    split: { protein, carbs, fat },
  };
}

const MACRO_LABEL = { protein: "Protein", carbs: "Carbs", fat: "Fat" } as const;

/**
 * One line that says where the day stands. Protein leads because it is the
 * macro the app coaches toward; carbs or fat only speak up when past target.
 */
export function nutritionVerdict(totals: MacroTotals, targets: MacroTargets, mealCount: number) {
  if (mealCount === 0 || totals.calories <= 0) return "Nothing logged yet today.";
  const over = Math.round(totals.calories - targets.calories);
  const kcal = over > 0
    ? `${over.toLocaleString("en-US")} kcal over target.`
    : `${remaining(totals.calories, targets.calories).toLocaleString("en-US")} kcal left.`;
  const pastTarget = (["fat", "carbs"] as const).find(
    (key) => targets[key] > 0 && totals[key] > targets[key] * 1.05
  );
  if (pastTarget) return `${kcal} ${MACRO_LABEL[pastTarget]} is past target.`;
  if (targets.protein > 0 && remaining(totals.protein, targets.protein) >= targets.protein * 0.2) {
    return `${kcal} Protein is the gap.`;
  }
  return `${kcal} Macros are on pace.`;
}

/** Verdict for a finished day the user is looking back on. */
export function pastDayVerdict(weekday: string, totals: MacroTotals, targets: MacroTargets, logged: boolean) {
  if (!logged || totals.calories <= 0) return `Nothing was logged on ${weekday}.`;
  const short = remaining(totals.protein, targets.protein);
  const tail = short >= 5 ? `${short}g protein short.` : "protein on target.";
  return `${weekday} closed at ${totals.calories.toLocaleString("en-US")} kcal, ${tail}`;
}

export type DayCompleteness = "complete" | "partial" | "none";

/**
 * A day is complete when food reached 90% of the calorie target (within 10%,
 * or over). Calories are the one rule both stores can answer: sample history
 * keeps day totals only, with no meal slots.
 */
export function dayCompleteness(calories: number, targetCalories: number): DayCompleteness {
  if (calories <= 0) return "none";
  if (targetCalories > 0 && calories >= targetCalories * 0.9) return "complete";
  return "partial";
}

/**
 * The open slots still ahead today, in order, from the slot Quick log offers
 * next. The snack is always optional, so it counts as open until logged.
 */
export function openSlotsFrom(next: MealType, meals: MealRecord[]): MealType[] {
  const logged = new Set(meals.map((meal) => meal.mealType));
  const start = MEAL_ORDER.indexOf(next);
  return MEAL_ORDER.slice(start).filter((slot) => !logged.has(slot));
}

export function slotLabel(slot: MealType) {
  return formatMealType(slot);
}

/**
 * The protein to aim for in the next slot: the gap split over the slots still
 * open (102g over dinner and a snack is about 50g for dinner), rounded to 5.
 */
export function slotProteinTarget(proteinLeft: number, openSlots: number) {
  if (proteinLeft <= 0) return 0;
  const share = proteinLeft / Math.max(1, openSlots);
  return Math.max(5, Math.round(share / 5) * 5);
}
