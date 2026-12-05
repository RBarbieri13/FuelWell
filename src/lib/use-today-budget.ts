"use client";

import type { MacroTargets, MacroTotals, MealRecord } from "@/lib/fuelwell-data";
import { computeDayBudget } from "@/lib/use-day-log";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";

/**
 * LOG's single source for targets and what is left (computeDayBudget), fed with
 * the meals and totals the page shows, so Today, Progress and Log agree. The
 * server's targets stand in until the goal plan has loaded.
 */
export function useTodayBudget(input: {
  date: string;
  meals: MealRecord[];
  totals: MacroTotals;
  targets: MacroTargets;
  goal?: string;
}) {
  const { goalPlan, integrationSummary, goalPlanLoaded } = useGoalContextStore();
  const override = usePreviewOnboardingOverride();
  const context = computeDayBudget({
    date: input.date,
    meals: input.meals,
    totals: input.totals,
    targets: input.targets,
    profile: { goal: input.goal },
    goalPlan: goalPlanLoaded ? goalPlan ?? undefined : undefined,
    integration: integrationSummary ?? undefined,
    overrideMacros: override?.macros ?? null,
  });
  return { context, goalPlan: goalPlanLoaded ? goalPlan ?? null : null };
}
