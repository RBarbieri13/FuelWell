import { serverCalendarDay } from "@/lib/server-calendar-day";
import { loadDayMeals } from "@/lib/day-log-repository";
import type { Metadata } from "next";
import { resolveAppIdentity } from "@/lib/app-identity";
import { DashboardClient } from "./dashboard-client";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { sumMeals } from "@/lib/fuelwell-data";
import { resolveDashboardInputs } from "./dashboard-data";
import { getSampleDay } from "@/lib/preview-session";
import { loadServerDailyGoalContext } from "@/lib/server-goal-context";

// Route-level chrome: the tab / iOS webview title said "FuelWell — AI Nutrition
// Coach" on every screen, so nothing identified where you actually were.
export const metadata: Metadata = {
  title: "Today · FuelWell",
};

export default async function DashboardPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const sample = getSampleDay();
    return (
      <DashboardClient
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
        "display_name, calorie_target, protein_target, carbs_target, fat_target, onboarding_complete, goal, dietary_preference, allergies"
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
  if (inputs.unavailable) {
    return (
      <div className="fw-app-surface min-h-full">
        <main className="fw-page-inner py-8">
          <Card className="mx-auto max-w-2xl p-6 text-center md:p-10">
            <h1 className="fw-heading text-xl md:text-2xl">Today is unavailable</h1>
            <p className="fw-muted mx-auto mt-2 max-w-md text-sm md:text-base" role="alert">
              We could not load your targets and totals, so none are shown. Nothing was changed.
            </p>
            <Link href="/app/dashboard" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary-700 px-5 text-sm font-black text-white">
              Try again
            </Link>
          </Card>
        </main>
      </div>
    );
  }
  const { profile, profileTargets, fallbackTotals } = inputs;
  const mealTotals = sumMeals(meals);
  const goalContext = await loadServerDailyGoalContext(supabase, {
    userId: user.id,
    date: today,
    meals,
    totals: mealTotals.calories > 0 ? mealTotals : fallbackTotals,
    targets: profileTargets,
    profile: { goal: profile?.goal },
  });

  return (
    <DashboardClient
      displayName={profile?.display_name || user?.email?.split("@")[0] || "there"}
      targets={goalContext.targets}
      fallbackTotals={fallbackTotals}
      meals={meals}
      onboardingComplete={profile?.onboarding_complete ?? false}
      goal={profile?.goal || "lose"}
      dietaryPreference={profile?.dietary_preference || "none"}
      allergies={profile?.allergies || []}
    />
  );
}
