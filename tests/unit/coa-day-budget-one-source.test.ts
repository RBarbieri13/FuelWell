import { describe, expect, it } from "vitest";
import { previewDayGoalContext } from "@/lib/coach/client-store";
import { computeDayBudget } from "@/lib/use-day-log";
import { previewSnapshotSchema } from "@/lib/coach/preview-snapshot";
import { buildDefaultGoalPlan, buildPreviewGarminSummary } from "@/lib/goal-context";
import { SAMPLE_MEALS, SAMPLE_TARGETS, sumMeals } from "@/lib/fuelwell-data";

const date = "2026-12-05";
const meals = SAMPLE_MEALS.map((meal) => ({ ...meal, loggedAt: `${date}T12:00:00.000Z` }));
const totals = sumMeals(meals);

function serverRemaining(context: ReturnType<typeof previewDayGoalContext>) {
  const parsed = previewSnapshotSchema.parse({
    date, meals, totals, targets: context.targets, workouts: [], grocery: [], bodyLog: [],
    preferences: { diets: [], allergies: [], likes: [], dislikes: [] }, profile: { goal: "lose" },
    goalPlan: context.goalPlan, integration: context.integration,
  });
  return parsed.goalContext.remaining;
}

describe("fault 12: Coach welcome and Coach replies read one day budget", () => {
  it.each([
    ["default sample day", {}],
    ["setup override macros", { overrideMacros: { calories: 1900, protein: 150, carbs: 200, fat: 60 } }],
    ["saved goal plan", { goalPlan: buildDefaultGoalPlan({ targets: { ...SAMPLE_TARGETS, calories: 2000 } }) }],
    ["goal plan with Garmin", { goalPlan: buildDefaultGoalPlan({ targets: SAMPLE_TARGETS }), integration: buildPreviewGarminSummary(date) }],
  ])("%s", (_label, extra) => {
    const input = { date, meals, totals, targets: SAMPLE_TARGETS, profile: { goal: "lose" }, ...extra };
    const screen = computeDayBudget(input).remaining;
    const sent = previewDayGoalContext(input);
    expect(sent.remaining).toEqual(screen);
    expect(serverRemaining(sent)).toEqual(screen);
  });
});
