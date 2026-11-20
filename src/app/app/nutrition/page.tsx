import { serverCalendarDay } from "@/lib/server-calendar-day";
import { loadDayMeals } from "@/lib/day-log-repository";
import type { Metadata } from "next";
import { NutritionDetailSurface } from "@/components/daily-detail/detail-surfaces";
import { resolveAppIdentity } from "@/lib/app-identity";
import { DEFAULT_TARGETS, sumMeals } from "@/lib/fuelwell-data";
import { getSampleDay } from "@/lib/preview-session";
import { loadServerDailyGoalContext } from "@/lib/server-goal-context";

// Route-level chrome, matching Dashboard / Progress: the tab and iOS webview
// title is the only label for this screen once the header scrolls away.
export const metadata: Metadata = {
  title: "Nutrition detail · FuelWell",
};

export default async function NutritionPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const sample = getSampleDay();
    return <NutritionDetailSurface meals={sample.meals} targets={sample.targets} />;
  }

  const { supabase, user } = identity;

  const { date: today, timeZone } = await serverCalendarDay();

  const [profileResult, meals] = await Promise.all([
    supabase
      .from("profiles")
      .select("calorie_target, protein_target, carbs_target, fat_target, goal")
      .eq("id", user.id)
      .single(),
    loadDayMeals(supabase, user.id, today, timeZone),
  ]);

  const targets = {
    calories: profileResult.data?.calorie_target ?? DEFAULT_TARGETS.calories,
    protein: profileResult.data?.protein_target ?? DEFAULT_TARGETS.protein,
    carbs: profileResult.data?.carbs_target ?? DEFAULT_TARGETS.carbs,
    fat: profileResult.data?.fat_target ?? DEFAULT_TARGETS.fat,
  };
  const goalContext = await loadServerDailyGoalContext(supabase, {
    userId: user.id,
    date: today,
    meals,
    totals: sumMeals(meals),
    targets,
    profile: { goal: profileResult.data?.goal },
  });

  return <NutritionDetailSurface meals={meals} targets={goalContext.targets} />;
}
