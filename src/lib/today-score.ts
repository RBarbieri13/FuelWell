"use client";

import { useEffect } from "react";
import {
  buildScoreContributors,
  calculateHealthScore,
  nutritionScoreParts,
  sumMeals,
  type MacroTargets,
  type MacroTotals,
  type MealRecord,
} from "@/lib/fuelwell-data";
import type { PreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { useDayLog } from "@/lib/use-day-log";

type DayLogMode = "unknown" | "authenticated" | "preview" | "anonymous";

/** Targets after a preview onboarding override, as the dashboard shows them. */
export function effectiveTargets(targets: MacroTargets, override: PreviewOnboardingOverride | null): MacroTargets {
  return {
    calories: Number(override?.macros?.calories) || targets.calories,
    protein: Number(override?.macros?.protein) || targets.protein,
    carbs: Number(override?.macros?.carbs) || targets.carbs,
    fat: Number(override?.macros?.fat) || targets.fat,
  };
}

/**
 * Today's score from the day log. The server's meals stand in only until the
 * day log answers, so a meal logged or deleted on this device moves the score
 * everywhere at once. Day totals from `daily_logs` count only for a signed-in
 * day with no meal rows; the sample day never falls back.
 */
export function todayScore({
  liveMeals,
  mode,
  serverMeals,
  fallbackTotals,
  targets,
}: {
  liveMeals: MealRecord[];
  mode: DayLogMode;
  serverMeals: MealRecord[];
  fallbackTotals?: MacroTotals;
  targets: MacroTargets;
}) {
  const meals = mode === "unknown" ? serverMeals : liveMeals;
  const totals = sumMeals(meals, mode === "preview" || mode === "anonymous" ? undefined : fallbackTotals);
  const contributors = buildScoreContributors(totals, targets, meals.length);
  const healthScore = calculateHealthScore(contributors);
  const parts = healthScore === null ? [] : nutritionScoreParts(totals, targets) ?? [];
  return { meals, totals, mealCount: meals.length, contributors, healthScore, parts };
}

/** The one source for today's score on the dashboard and the score page. */
export function useTodayScore(input: {
  serverMeals: MealRecord[];
  fallbackTotals?: MacroTotals;
  targets: MacroTargets;
}) {
  const { meals: liveMeals, persistence, hydrateDayLog } = useDayLog();
  useEffect(() => {
    hydrateDayLog(input.serverMeals);
  }, [hydrateDayLog, input.serverMeals]);
  return todayScore({ ...input, liveMeals, mode: persistence.mode });
}
