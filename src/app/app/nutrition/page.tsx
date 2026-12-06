import { serverCalendarDay } from "@/lib/server-calendar-day";
import { loadDayMeals } from "@/lib/day-log-repository";
import type { Metadata } from "next";
import { NutritionDetailSurface } from "@/components/daily-detail/detail-surfaces";
import { resolveAppIdentity } from "@/lib/app-identity";
import { sumMeals } from "@/lib/fuelwell-data";
import { accountDayView, previewDayView } from "@/lib/nutrition-day-view";
import { redirect } from "next/navigation";
import { dayParamNeedsCleanUrl, parseDayParam } from "@/lib/nutrition-week";
import { getPreviewDay } from "@/lib/preview-session";
import { serverPreviewKind } from "@/lib/server-preview-kind";
import { loadDashboardGoalContext, resolveDashboardInputs } from "../dashboard/dashboard-data";
import { DashboardUnavailable } from "../dashboard/dashboard-unavailable";

// Route-level chrome, matching Dashboard / Progress: the tab and iOS webview
// title is the only label for this screen once the header scrolls away.
export const metadata: Metadata = {
  title: "Nutrition detail · FuelWell",
};

export default async function NutritionPage({
  searchParams,
}: {
  searchParams?: Promise<{ date?: string | string[] }>;
} = {}) {
  const params = (await searchParams) ?? {};
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const kind = await serverPreviewKind(identity.mode);
    const sample = getPreviewDay(kind);
    const { date: today } = await serverCalendarDay();
    if (dayParamNeedsCleanUrl(params.date, today)) redirect("/app/nutrition");
    const view = previewDayView(parseDayParam(params.date, today), today, sample.meals, sample.targets, { history: kind !== "new-user" });
    return <NutritionDetailSurface meals={sample.meals} targets={sample.targets} view={view} />;
  }

  const { supabase, user } = identity;

  const { date: today, timeZone } = await serverCalendarDay();
  if (dayParamNeedsCleanUrl(params.date, today)) redirect("/app/nutrition");
  const selected = parseDayParam(params.date, today);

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

  const view = await accountDayView(supabase, user.id, selected, today, timeZone, meals, goalContext.targets);

  return <NutritionDetailSurface meals={meals} targets={goalContext.targets} view={view} />;
}
