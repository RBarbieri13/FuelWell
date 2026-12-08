import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MealPlanPersistence, PlanDay } from "@/lib/use-meal-plan";

const state = vi.hoisted(() => ({ days: [] as PlanDay[], persistence: {} as MealPlanPersistence }));

vi.mock("@/lib/use-meal-plan", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/use-meal-plan")>(),
  useMealPlan: () => ({ ...state, setPlanMeal: vi.fn(), createStarterMealPlan: vi.fn() }),
}));
vi.mock("@/lib/use-day-log", () => ({
  useDayLog: () => ({
    addMeal: vi.fn(),
    totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    targets: { calories: 2250, protein: 175, carbs: 240, fat: 75 },
  }),
}));

const { default: MealPlanPage } = await import("@/app/app/meal-plan/page");

function render(persistence: Partial<MealPlanPersistence>, days: PlanDay[] = []) {
  state.days = days;
  state.persistence = { mode: "unknown", status: "idle", userId: null, weekStart: "2026-11-30", error: null, ...persistence };
  return renderToStaticMarkup(createElement(MealPlanPage));
}

describe("meal plan page during and after a load", () => {
  beforeEach(() => { state.days = []; });

  for (const [label, persistence] of [
    ["first load", { status: "idle" }],
    ["loading", { status: "loading" }],
    ["retrying after a failure", { status: "loading", error: null }],
  ] as const) {
    it(`shows no Start button while ${label}`, () => {
      const html = render(persistence);
      expect(html).not.toContain("Start this week");
      expect(html).not.toContain("Plan this week");
      expect(html).not.toContain("Meal plan unavailable");
    });
  }

  it("shows the unavailable card with Try again, and no Start button, after a failed load", () => {
    const html = render({ status: "error", error: "offline" });
    expect(html).toContain("Meal plan unavailable");
    expect(html).toContain("Try again");
    expect(html).not.toContain("Start this week");
  });

  it("offers Start this week only after a load that returned no plan", () => {
    expect(render({ mode: "authenticated", status: "saved", userId: "user-a" })).toContain("Start this week");
    expect(render({ mode: "preview", status: "saved" })).toContain("Start this week");
  });

  it("shows the saved week when the load returned one", () => {
    const html = render({ mode: "authenticated", status: "saved", userId: "user-a" }, [{
      id: "mon", label: "Mon", date: "Nov 30", iso: "2026-11-30", focus: "Saved week",
      meals: [{ slot: "Breakfast", title: "Saved oats", calories: 420, protein: 31, prep: "10 min", status: "planned" }],
    }]);
    expect(html).toContain("Saved oats");
    expect(html).not.toContain("Start this week");
  });
});
