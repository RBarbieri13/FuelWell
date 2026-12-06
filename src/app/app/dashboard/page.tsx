import { serverCalendarDay } from "@/lib/server-calendar-day";
import { loadDayMeals, loadMealsByDay } from "@/lib/day-log-repository";
import type { Metadata } from "next";
import { resolveAppIdentity } from "@/lib/app-identity";
import { DashboardClient } from "./dashboard-client";
import { DashboardUnavailable } from "./dashboard-unavailable";
import { sumMeals } from "@/lib/fuelwell-data";
import { loadDashboardGoalContext, resolveDashboardInputs } from "./dashboard-data";
import { getPreviewDay } from "@/lib/preview-session";
import { serverPreviewKind } from "@/lib/server-preview-kind";
import { addDays, weekOf } from "@/lib/nutrition-week";
import { accountDaysFrom, LB_PER_KG, type HistorySource } from "@/lib/progress-view";

// Route-level chrome: the tab / iOS webview title said "FuelWell — AI Nutrition
// Coach" on every screen, so nothing identified where you actually were.
export const metadata: Metadata = {
  title: "Today · FuelWell",
};

export default async function DashboardPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const kind = await serverPreviewKind(identity.mode);
    const sample = getPreviewDay(kind);
    const { date: today } = await serverCalendarDay();
    return (
      <DashboardClient
        scope="preview"
        newPreviewUser={kind === "new-user"}
        serverToday={today}
        history={{ kind: "sample" }}
        displayName={sample.user.displayName}
        targets={sample.targets}
        fallbackTotals={sample.totals}
        meals={sample.meals}
        onboardingComplete
        goal={sample.user.goal}
        dietaryPreference={sample.user.dietaryPreference}
        allergies={sample.user.allergies}
      />
    );
  }

  const { supabase, user } = identity;

  const { date: today, timeZone } = await serverCalendarDay();

  const [profileResult, logResult, meals] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "display_name, calorie_target, protein_target, carbs_target, fat_target, onboarding_complete, goal, dietary_preference, allergies, weight_kg"
      )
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
  const { profile, profileTargets, fallbackTotals } = inputs;
  const mealTotals = sumMeals(meals);
  const goalResult = await loadDashboardGoalContext(supabase, {
    userId: user.id,
    date: today,
    meals,
    totals: mealTotals.calories > 0 ? mealTotals : fallbackTotals,
    targets: profileTargets,
    profile: { goal: profile?.goal },
  });
  if (goalResult.unavailable) return <DashboardUnavailable />;
  const { goalContext, garmin } = goalResult;

  // The week ring reads Monday to yesterday in one query. A failed read leaves
  // the past days blank and says so; it does not take Today down with it.
  const monday = weekOf(today)[0];
  let history: HistorySource = { kind: "account", days: [] };
  if (monday < today) {
    try {
      history = { kind: "account", days: accountDaysFrom(await loadMealsByDay(supabase, user.id, monday, addDays(today, -1), timeZone)) };
    } catch {
      history = { kind: "unavailable" };
    }
  }
  const weightKg = Number(profile?.weight_kg);

  return (
    <DashboardClient
      scope={user.id}
      serverToday={today}
      history={history}
      setupWeightLb={Number.isFinite(weightKg) && weightKg > 0 ? Math.round(weightKg * LB_PER_KG) : null}
      displayName={profile?.display_name || user?.email?.split("@")[0] || "there"}
      targets={goalContext.targets}
      fallbackTotals={fallbackTotals}
      meals={meals}
      onboardingComplete={profile?.onboarding_complete ?? false}
      goal={profile?.goal || "lose"}
      dietaryPreference={profile?.dietary_preference || "none"}
      allergies={profile?.allergies || []}
      activityUnavailable={garmin === "unavailable"}
    />
  );
}
