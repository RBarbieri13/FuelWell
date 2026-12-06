"use client";

import { useSyncExternalStore } from "react";
import { usePreviewIdentity } from "@/components/auth/preview-identity";
import type { MacroTargets, MealRecord } from "@/lib/fuelwell-data";
import { previewDayView, type DayView } from "@/lib/nutrition-day-view";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { isNewPreviewUser } from "@/lib/preview-user-kind";
import { effectiveTargets } from "@/lib/today-score";
import { useDayBudget, useDayLog } from "@/lib/use-day-log";

type ServerDay = {
  meals: MealRecord[];
  targets: MacroTargets;
  view?: DayView & { failed?: boolean };
};

const NO_MEALS: MealRecord[] = [];

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** Null on the server and the first client render: which preview user this is is only known on the device. */
function usePreviewKind(): "new-user" | "sample" | null {
  return useSyncExternalStore(subscribe, () => (isNewPreviewUser() ? "new-user" : "sample"), () => null);
}

/**
 * Daily review and Nutrition detail render on the server, which cannot tell a new preview
 * user from the sample user (cohesion audit #4, #5). The server's sample day is only a stand-in:
 * on the device, targets come from the day budget and the week is rebuilt from the day log,
 * with sample history for the sample user only.
 */
export function useClientDay(server: ServerDay): ServerDay {
  const preview = usePreviewIdentity();
  const kind = usePreviewKind();
  const override = usePreviewOnboardingOverride();
  const budget = useDayBudget();
  const { meals: live, persistence } = useDayLog();
  const targets = budget.loaded ? budget.context.targets : effectiveTargets(server.targets, override);
  if (!preview) return { ...server, targets };

  const meals = kind === "new-user" ? NO_MEALS : server.meals;
  if (!server.view) return { meals, targets };
  const todayMeals = persistence?.mode === "preview" ? live : meals;
  const { selected, today } = server.view.week;
  const view = previewDayView(selected, today, todayMeals, targets, { history: kind !== "new-user" });
  return { meals, targets, view };
}
