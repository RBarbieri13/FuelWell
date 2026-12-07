import { describe, expect, it } from "vitest";
import { bestFitWithin, mealSlotBudget, searchRestaurantMenus } from "@/lib/restaurant-menu";

const targets = { calories: 2000, protein: 150, carbs: 220, fat: 65 };

describe("Eat out best fit respects the meal slot", () => {
  it("gives a snack a small share of the day, capped by what is left", () => {
    const left = { calories: 1400, protein: 100, carbs: 150, fat: 40 };
    expect(mealSlotBudget("snack", targets, left)).toEqual({ calories: 300, protein: 23, carbs: 33, fat: 10 });
    expect(mealSlotBudget("dinner", targets, { calories: 400, protein: 20, carbs: 50, fat: 10 }).calories).toBe(400);
    expect(mealSlotBudget("lunch", targets, { calories: -50, protein: 0, carbs: 0, fat: 0 }).calories).toBe(0);
  });

  it("picks a snack within budget with 1,400 kcal left, even with High protein on", () => {
    const left = { calories: 1400, protein: 100, carbs: 150, fat: 40 };
    const budget = mealSlotBudget("snack", targets, left);
    const matches = searchRestaurantMenus({ preference: "high protein", remaining: budget, limit: 100_000 });
    expect(matches.some((result) => result.item.calories > 1000)).toBe(true);
    const best = bestFitWithin(matches, budget.calories);
    expect(best).not.toBeNull();
    expect(best!.item.calories).toBeLessThanOrEqual(budget.calories);
    const within = matches.filter((result) => result.item.calories <= budget.calories);
    expect(best!.score).toBe(Math.max(...within.map((result) => result.score)));
  });

  it("falls back to the lightest item when nothing fits", () => {
    const results = [
      { item: { calories: 900 }, score: 0.9 },
      { item: { calories: 500 }, score: 0.2 },
    ];
    expect(bestFitWithin(results, 300)?.item.calories).toBe(500);
    expect(bestFitWithin([], 300)).toBeNull();
  });
});
