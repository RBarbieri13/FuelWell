"use client";

import { useEffect } from "react";
import { dayActivityInputs, useActivitySource } from "@/components/daily-detail/activity-log";
import { useReadiness } from "@/components/movement/use-readiness";
import {
  buildScoreContributors,
  calculateHealthScore,
  nutritionScoreParts,
  type DaySignals,
  sumMeals,
  type MacroTargets,
  type MacroTotals,
  type MealRecord,
} from "@/lib/fuelwell-data";
import { usePreviewOnboardingOverride, type PreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { formatSleep } from "@/lib/recovery";
import { useDayBudget, useDayLog } from "@/lib/use-day-log";
import { useGoalContextStore } from "@/lib/use-goal-context";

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
  signals,
}: {
  liveMeals: MealRecord[];
  mode: DayLogMode;
  serverMeals: MealRecord[];
  fallbackTotals?: MacroTotals;
  targets: MacroTargets;
  signals?: DaySignals;
}) {
  const meals = mode === "unknown" ? serverMeals : liveMeals;
  const totals = sumMeals(meals, mode === "preview" || mode === "anonymous" ? undefined : fallbackTotals);
  const contributors = buildScoreContributors(totals, targets, meals.length, signals);
  const healthScore = calculateHealthScore(contributors);
  const parts = healthScore === null ? [] : nutritionScoreParts(totals, targets) ?? [];
  return { meals, totals, mealCount: meals.length, contributors, healthScore, parts };
}

/**
 * The one source for today's score on the dashboard and the score page. Targets come
 * from the day budget once the plan has loaded, so both screens score against the
 * same targets (cohesion audit #12); the passed targets stand in until then.
 */
export function useTodayScore(input: {
  serverMeals: MealRecord[];
  fallbackTotals?: MacroTotals;
  targets: MacroTargets;
}) {
  const { meals: liveMeals, persistence, hydrateDayLog } = useDayLog();
  const budget = useDayBudget();
  const override = usePreviewOnboardingOverride();
  const targets = budget.loaded ? budget.context.targets : effectiveTargets(input.targets, override);
  const source = useActivitySource();
  const { integrationSummary } = useGoalContextStore();
  const { inputs: recoveryInputs, wearableLabel } = useReadiness();
  useEffect(() => {
    hydrateDayLog(input.serverMeals);
  }, [hydrateDayLog, input.serverMeals]);
  const activity = source.logState === "ready" ? dayActivityInputs(source, integrationSummary) : null;
  const signals: DaySignals = {
    activity: activity
      ? { count: activity.count, minutes: activity.minutes, steps: activity.steps?.steps, connectedLabel: wearableLabel ?? undefined }
      : undefined,
    recovery: {
      sleepLabel: recoveryInputs.sleepMinutes !== undefined ? formatSleep(recoveryInputs.sleepMinutes) : undefined,
      connectedLabel: wearableLabel ?? undefined,
    },
  };
  return todayScore({ ...input, targets, liveMeals, mode: persistence.mode, signals });
}
