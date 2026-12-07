import { serverCalendarDay } from "@/lib/server-calendar-day";
import { loadDayMeals, loadMealsByDay } from "@/lib/day-log-repository";
import { addDays } from "@/lib/nutrition-week";
import { accountDaysFrom, type HistorySource } from "@/lib/progress-view";
import type { Metadata } from "next";
import { ProgressClient } from "./progress-client";
import { resolveAppIdentity } from "@/lib/app-identity";
import { sumMeals } from "@/lib/fuelwell-data";
import { getPreviewDay } from "@/lib/preview-session";
import { serverPreviewKind } from "@/lib/server-preview-kind";
import { loadDashboardGoalContext, resolveDashboardInputs } from "../dashboard/dashboard-data";
import { DashboardUnavailable } from "../dashboard/dashboard-unavailable";

// Route-level chrome, matching Dashboard: the tab / iOS webview title is the
// only label for the current screen once the header scrolls away.
export const metadata: Metadata = {
  title: "Progress · FuelWell",
};

/**
 * Progress reads the same day data as Dashboard and Daily review: preview
 * hosts get the shared sample day, signed-in users get their profile targets
 * (through the same goal-context adapter) plus today's logged meals. The
 * client store then keeps the page live as meals are logged.
 */
export default async function ProgressPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    // Re-audit B6: the frame follows the preview-kind cookie, so a new preview user never sees the sample day.
    const sample = getPreviewDay(await serverPreviewKind(identity.mode));
    const { date: today } = await serverCalendarDay();
    return (
      <ProgressClient
        scope="preview"
        serverToday={today}
        history={{ kind: "sample" }}
        meals={sample.meals}
        targets={sample.targets}
        goal={sample.user.goal}
      />
    );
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
  if (inputs.unavailable) return <DashboardUnavailable page="Progress" />;
  const goalResult = await loadDashboardGoalContext(supabase, {
    userId: user.id,
    date: today,
    meals,
    totals: sumMeals(meals),
    targets: inputs.profileTargets,
    profile: { goal: inputs.profile?.goal },
  });
  if (goalResult.unavailable) return <DashboardUnavailable page="Progress" />;
  const { goalContext } = goalResult;

  // One read covers the longest range (90 days). A failed read leaves the past
  // days empty and labelled, rather than taking the page down.
  let history: HistorySource;
  try {
    history = { kind: "account", days: accountDaysFrom(await loadMealsByDay(supabase, user.id, addDays(today, -89), addDays(today, -1), timeZone)) };
  } catch {
    history = { kind: "unavailable" };
  }

  return (
    <ProgressClient
      scope={user.id}
      serverToday={today}
      history={history}
      meals={meals}
      targets={goalContext.targets}
      goal={inputs.profile?.goal ?? undefined}
    />
  );
}
