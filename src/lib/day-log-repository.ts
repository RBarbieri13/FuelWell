import { calendarDate, localDayBounds } from "@/lib/calendar-day";
import { commitLogChange, type LogWrite } from "@/lib/log-transaction";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  formatMealType,
  type MealItem,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";

type DatabaseMealItem = {
  id: string;
  custom_name: string | null;
  nutrition_source?: MealItem["nutritionSource"] | null;
  servings: number | null;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
};

type DatabaseMeal = {
  id: string;
  meal_type: MealType;
  name: string | null;
  logged_at: string;
  meal_items?: DatabaseMealItem[] | null;
};

const MEAL_SELECT =
  "id, meal_type, name, logged_at, meal_items(id, custom_name, nutrition_source, servings, calories, protein, carbs, fat)";

function mapItem(item: DatabaseMealItem): MealItem {
  return {
    id: item.id,
    name: item.custom_name || "Logged food",
    ...(item.nutrition_source ? { nutritionSource: item.nutrition_source } : {}),
    servings: Number(item.servings ?? 1),
    calories: Number(item.calories ?? 0),
    protein: Number(item.protein ?? 0),
    carbs: Number(item.carbs ?? 0),
    fat: Number(item.fat ?? 0),
  };
}

function mapMeal(meal: DatabaseMeal): MealRecord {
  return {
    id: meal.id,
    mealType: meal.meal_type,
    name: meal.name || formatMealType(meal.meal_type),
    loggedAt: meal.logged_at,
    items: (meal.meal_items ?? []).map(mapItem),
  };
}

function errorMessage(error: { message?: string } | null, fallback: string) {
  return error?.message || fallback;
}

export async function loadDayMeals(
  supabase: SupabaseClient,
  userId: string,
  date: string, timeZone = "UTC",
): Promise<MealRecord[]> {
  const { start, end } = localDayBounds(date, timeZone);
  const { data, error } = await supabase
    .from("meals")
    .select(MEAL_SELECT)
    .eq("user_id", userId)
    .gte("logged_at", start)
    .lt("logged_at", end)
    .order("logged_at", { ascending: true });

  if (error) throw new Error(errorMessage(error, "Unable to load meals."));
  return ((data ?? []) as DatabaseMeal[]).map(mapMeal);
}

export async function saveMeal(
  supabase: SupabaseClient, userId: string, date: string, meal: MealRecord, timeZone = "UTC", write?: LogWrite,
): Promise<MealRecord[]> {
  await commitLogChange(supabase, userId, date, timeZone, "save_meal", meal, write);
  return loadDayMeals(supabase, userId, date, timeZone);
}

export async function updateDayMealItem(
  supabase: SupabaseClient, userId: string, date: string, mealId: string, itemId: string,
  patch: Partial<Omit<MealItem, "id">>, timeZone = "UTC", write?: LogWrite,
): Promise<MealRecord[]> {
  await commitLogChange(supabase, userId, date, timeZone, "patch_meal_item", { mealId, itemId, patch }, write);
  return loadDayMeals(supabase, userId, date, timeZone);
}

export async function deleteDayMeal(
  supabase: SupabaseClient, userId: string, date: string, mealId: string, timeZone = "UTC", write?: LogWrite,
): Promise<MealRecord[]> {
  await commitLogChange(supabase, userId, date, timeZone, "delete_meal", { mealId }, write);
  return loadDayMeals(supabase, userId, date, timeZone);
}

/**
 * Meals for a run of local days, grouped by the local date each was logged
 * on. One query for the whole range (the week strip's dots and a past day).
 */
export async function loadMealsByDay(
  supabase: SupabaseClient,
  userId: string,
  firstDate: string,
  lastDate: string,
  timeZone = "UTC",
): Promise<Map<string, MealRecord[]>> {
  const { start } = localDayBounds(firstDate, timeZone);
  const { end } = localDayBounds(lastDate, timeZone);
  const { data, error } = await supabase
    .from("meals")
    .select(MEAL_SELECT)
    .eq("user_id", userId)
    .gte("logged_at", start)
    .lt("logged_at", end)
    .order("logged_at", { ascending: true });

  if (error) throw new Error(errorMessage(error, "Unable to load meals."));
  const byDay = new Map<string, MealRecord[]>();
  for (const meal of ((data ?? []) as DatabaseMeal[]).map(mapMeal)) {
    const day = calendarDate(new Date(meal.loggedAt), timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), meal]);
  }
  return byDay;
}
