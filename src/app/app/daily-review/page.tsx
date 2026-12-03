import { serverCalendarDay } from "@/lib/server-calendar-day";
import { loadDayMeals } from "@/lib/day-log-repository";
import type { Metadata } from "next";
import { DailyReviewSurface } from "@/components/daily-detail/detail-surfaces";
import { resolveAppIdentity } from "@/lib/app-identity";
import { sumMeals } from "@/lib/fuelwell-data";
import { getSampleDay } from "@/lib/preview-session";
import { loadDashboardGoalContext, resolveDashboardInputs } from "../dashboard/dashboard-data";
import { DashboardUnavailable } from "../dashboard/dashboard-unavailable";

// Route-level chrome, matching Dashboard: the tab / iOS webview title is the
// only label for the current screen once the header scrolls away.
export const metadata: Metadata = {
  title: "Daily review · FuelWell",
};

export default async function DailyReviewPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const sample = getSampleDay();
    return <DailyReviewSurface meals={sample.meals} targets={sample.targets} />;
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

  const inputs = resolveDashboardInputs(profileResult);
  if (inputs.unavailable) return <DashboardUnavailable />;
  const goalResult = await loadDashboardGoalContext(supabase, {
    userId: user.id,
    date: today,
    meals,
    totals: sumMeals(meals),
    targets: inputs.profileTargets,
    profile: { goal: inputs.profile?.goal },
  });
  if (goalResult.unavailable) return <DashboardUnavailable />;
  const { goalContext } = goalResult;

  return <DailyReviewSurface meals={meals} targets={goalContext.targets} />;
}
