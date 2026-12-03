import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBodyLog } from "@/lib/body-log-repository";
import { loadDayMeals } from "@/lib/day-log-repository";
import { loadGroceryList } from "@/lib/grocery-repository";
import { loadWorkoutLog } from "@/lib/workout-log-repository";
import { DEFAULT_TARGETS, sumMeals } from "@/lib/fuelwell-data";
import { loadServerDailyGoalContext } from "@/lib/server-goal-context";
import type { CoachDaySnapshot } from "./types";

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export async function loadCoachDaySnapshot(
  supabase: SupabaseClient, userId: string, date: string, timeZone = "UTC",
): Promise<CoachDaySnapshot> {
  const [profileResult, meals, workouts, grocery, bodyLog] = await Promise.all([
    supabase.from("profiles")
      .select("display_name, meals_per_day, experience_level, goal, activity_level, dietary_preference, weight_kg, height_cm, preferences_jsonb, allergies, calorie_target, protein_target, carbs_target, fat_target")
      .eq("id", userId).single(),
    loadDayMeals(supabase, userId, date, timeZone),
    loadWorkoutLog(supabase, userId, date),
    loadGroceryList(supabase, userId, date),
    loadBodyLog(supabase, userId),
  ]);
  if (profileResult.error || !profileResult.data) throw new Error("Coach profile unavailable.");
  const row = profileResult.data;
  const prefs = row.preferences_jsonb ?? {};
  const preferences: CoachDaySnapshot["preferences"] = {
    diets: strings(prefs.diets), likes: strings(prefs.likes), dislikes: strings(prefs.dislikes),
    allergies: strings(prefs.allergies ?? row.allergies).filter((item) => item.trim().toLowerCase() !== "none"),
    units: prefs.units === "imperial" ? "imperial" : "metric",
  };
  const profile = {
    displayName: row.display_name ?? undefined,
    goal: row.goal ?? undefined,
    activityLevel: row.activity_level ?? undefined,
    dietaryPreference: row.dietary_preference ?? undefined,
    weightKg: row.weight_kg ?? undefined,
    heightCm: row.height_cm ?? undefined,
  };
  const totals = sumMeals(meals);
  const goalContext = await loadServerDailyGoalContext(supabase, {
    userId, date, meals, totals, profile,
    targets: {
      calories: row.calorie_target ?? DEFAULT_TARGETS.calories,
      protein: row.protein_target ?? DEFAULT_TARGETS.protein,
      carbs: row.carbs_target ?? DEFAULT_TARGETS.carbs,
      fat: row.fat_target ?? DEFAULT_TARGETS.fat,
    },
    requireSuccessfulReads: true,
  });
  return {
    date, profile, preferences, meals, workouts, grocery, bodyLog, totals,
    onboardingProfile: {
      meals_per_day: row.meals_per_day, experience_level: row.experience_level,
      preferences_jsonb: { onboarding: prefs.onboarding },
    },
    targets: goalContext.targets, goalPlan: goalContext.goalPlan,
    integration: goalContext.integration, goalContext,
  };
}
