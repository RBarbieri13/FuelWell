import type { MealType } from "@/lib/fuelwell-data";

const MEAL_TYPES: readonly MealType[] = ["breakfast", "lunch", "dinner", "snack"];
const MAIN_MEALS: readonly MealType[] = ["breakfast", "lunch", "dinner"];

export function isMealType(value: unknown): value is MealType {
  return typeof value === "string" && (MEAL_TYPES as readonly string[]).includes(value);
}

/**
 * The meal Quick log offers first. A main meal whose window has passed is
 * not offered again (an unlogged breakfast at 2pm is not what you are about
 * to eat), and once every remaining main meal is logged it offers a snack.
 */
export function nextOpenMeal(loggedTypes: Iterable<MealType>, now: Date): MealType {
  const logged = new Set(loggedTypes);
  const hour = now.getHours();
  const start = hour < 11 ? 0 : hour < 16 ? 1 : 2;
  for (let index = start; index < MAIN_MEALS.length; index += 1) {
    if (!logged.has(MAIN_MEALS[index])) return MAIN_MEALS[index];
  }
  return "snack";
}
