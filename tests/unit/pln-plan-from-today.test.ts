import { describe, expect, it } from "vitest";
import { nextOpenSlot, planGroceries } from "@/lib/meal-plan-logic";
import { buildStarterDays, starterPlanMessage } from "@/lib/use-meal-plan";
import { RECIPES } from "@/lib/recipes-data";
import type { PlanDay, PlannedMeal } from "@/lib/meal-plan-types";

const SATURDAY = new Date(2026, 11, 5, 9, 30);
const SUNDAY = new Date(2026, 11, 6, 20, 0);
const WEDNESDAY = new Date(2026, 11, 2, 7, 0);

function planned(recipeIndex: number, status: PlannedMeal["status"] = "planned"): PlannedMeal {
  const recipe = RECIPES.filter((candidate) => candidate.meal === "Dinner")[recipeIndex];
  return { slot: "Dinner", recipeId: recipe.id, title: recipe.title, calories: 500, protein: 40, prep: "20 min", status };
}

function day(iso: string, meals: PlannedMeal[]): PlanDay {
  return { id: iso, label: iso, date: iso, iso, focus: "", meals };
}

describe("starter plan never creates a past day (lead decision A)", () => {
  it("on a Saturday plans Saturday and Sunday only, and says next week waits", () => {
    const days = buildStarterDays(SATURDAY);
    expect(days.map((entry) => entry.iso)).toEqual(["2026-12-05", "2026-12-06"]);
    expect(days.map((entry) => entry.label)).toEqual(["Sat", "Sun"]);
    expect(days.map((entry) => entry.id)).toEqual(["sat", "sun"]);
    expect(days.map((entry) => entry.date)).toEqual(["Dec 5", "Dec 6"]);
    expect(days.every((entry) => entry.meals.every((meal) => meal.status !== "logged"))).toBe(true);
    expect(starterPlanMessage(days)).toBe("Planned Sat and Sun. Next week can be planned from Monday.");
  });

  it("on a Sunday plans Sunday only", () => {
    const days = buildStarterDays(SUNDAY);
    expect(days.map((entry) => entry.iso)).toEqual(["2026-12-06"]);
    expect(starterPlanMessage(days)).toBe("Planned Sun. Next week can be planned from Monday.");
  });

  it("midweek plans today through Sunday", () => {
    const days = buildStarterDays(WEDNESDAY);
    expect(days.map((entry) => entry.iso)).toEqual(["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(starterPlanMessage(days)).toBe("Planned Wed to Sun.");
  });
});

describe("plan to groceries counts from today (lead decision B)", () => {
  const week = [
    day("2026-12-01", [planned(0)]),
    day("2026-12-05", [planned(1), planned(2, "logged")]),
    day("2026-12-06", [planned(3), { ...planned(4), status: "open" }]),
  ];

  it("on a Saturday leaves out Tuesday's meal and the logged one", () => {
    const plan = planGroceries(week, [], "2026-12-05");
    expect(plan.mealCount).toBe(2);
    const sources = new Set(plan.additions.flatMap((addition) => addition.sources));
    expect(sources.has(week[0].meals[0].title)).toBe(false);
  });

  it("on a Sunday counts Sunday only", () => {
    expect(planGroceries(week, [], "2026-12-06").mealCount).toBe(1);
  });

  it("never names a past open slot as next", () => {
    const pastOpen = [day("2026-12-01", [{ ...planned(0), status: "open" }])];
    expect(nextOpenSlot(pastOpen, "2026-12-05")).toBeUndefined();
    expect(nextOpenSlot(week, "2026-12-06")?.day.iso).toBe("2026-12-06");
  });
});
