import { resolveAppIdentity } from "@/lib/app-identity";
import { ScoreDetail } from "@/components/daily-detail/score-detail";
import { loadDayMeals } from "@/lib/day-log-repository";
import { sumMeals } from "@/lib/fuelwell-data";
import { getPreviewDay } from "@/lib/preview-session";
import { serverCalendarDay } from "@/lib/server-calendar-day";
import { serverPreviewKind } from "@/lib/server-preview-kind";
import { loadDashboardGoalContext, resolveDashboardInputs } from "../dashboard-data";
import { DashboardUnavailable } from "../dashboard-unavailable";

// The score itself is worked out on the client from the same day log the
// dashboard reads (useTodayScore), so a meal logged or deleted on this device
// moves both at once. The server supplies the first paint only.
export default async function ScoreDetailPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    // Re-audit B6: the frame follows the preview-kind cookie, so a new preview user never sees the sample day.
    const sample = getPreviewDay(await serverPreviewKind(identity.mode));
    return <ScoreDetail serverMeals={sample.meals} fallbackTotals={sample.totals} targets={sample.targets} />;
  }

  const { supabase, user } = identity;
  const { date: today, timeZone } = await serverCalendarDay();

  const [profileResult, logResult, meals] = await Promise.all([
    supabase
      .from("profiles")
      .select("calorie_target, protein_target, carbs_target, fat_target, goal")
      .eq("id", user.id)
      .single(),
    supabase
      .from("daily_logs")
      .select("calories_consumed, protein_consumed, carbs_consumed, fat_consumed")
      .eq("user_id", user.id)
      .eq("log_date", today)
      .maybeSingle(),
    loadDayMeals(supabase, user.id, today, timeZone),
  ]);

  const inputs = resolveDashboardInputs(profileResult, logResult);
  if (inputs.unavailable) return <DashboardUnavailable />;
  const mealTotals = sumMeals(meals);
  const goalResult = await loadDashboardGoalContext(supabase, {
    userId: user.id,
    date: today,
    meals,
    totals: mealTotals.calories > 0 ? mealTotals : inputs.fallbackTotals,
    targets: inputs.profileTargets,
    profile: { goal: inputs.profile?.goal },
  });
  if (goalResult.unavailable) return <DashboardUnavailable />;

  return <ScoreDetail serverMeals={meals} fallbackTotals={inputs.fallbackTotals} targets={goalResult.goalContext.targets} />;
}
