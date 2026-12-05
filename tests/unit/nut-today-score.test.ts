import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SAMPLE_MEALS, SAMPLE_TARGETS, sumMeals, type MealRecord } from "@/lib/fuelwell-data";
import { todayScore } from "@/lib/today-score";

const dinner: MealRecord = {
  id: "dinner-1",
  mealType: "dinner",
  name: "Salmon pasta",
  loggedAt: "2026-12-05T18:00:00.000Z",
  items: [{ id: "d1", name: "Salmon pasta", servings: 1, calories: 720, protein: 49, carbs: 80, fat: 20 }],
};

describe("today's score", () => {
  it("follows the device day log once it answers", () => {
    const before = todayScore({ liveMeals: SAMPLE_MEALS, mode: "preview", serverMeals: SAMPLE_MEALS, targets: SAMPLE_TARGETS });
    const after = todayScore({
      liveMeals: [...SAMPLE_MEALS, dinner],
      mode: "preview",
      serverMeals: SAMPLE_MEALS,
      targets: SAMPLE_TARGETS,
    });
    expect(before.healthScore).toBe(39);
    expect(after.mealCount).toBe(3);
    expect(after.healthScore).toBeGreaterThan(39);
  });

  it("has no score once every meal is deleted, even with sample totals as fallback", () => {
    const empty = todayScore({
      liveMeals: [],
      mode: "preview",
      serverMeals: SAMPLE_MEALS,
      fallbackTotals: sumMeals(SAMPLE_MEALS),
      targets: SAMPLE_TARGETS,
    });
    expect(empty.healthScore).toBeNull();
    expect(empty.parts).toEqual([]);
  });

  it("uses the server meals until the day log answers, and day totals for a signed-in day with no rows", () => {
    expect(
      todayScore({ liveMeals: [], mode: "unknown", serverMeals: SAMPLE_MEALS, targets: SAMPLE_TARGETS }).mealCount
    ).toBe(2);
    const fromTotals = todayScore({
      liveMeals: [],
      mode: "authenticated",
      serverMeals: [],
      fallbackTotals: sumMeals(SAMPLE_MEALS),
      targets: SAMPLE_TARGETS,
    });
    expect(fromTotals.healthScore).toBe(39);
  });

  it("splits the score into parts that add up to it", () => {
    for (const meals of [SAMPLE_MEALS, [...SAMPLE_MEALS, dinner], [dinner]]) {
      const score = todayScore({ liveMeals: meals, mode: "preview", serverMeals: [], targets: SAMPLE_TARGETS });
      expect(score.parts.reduce((sum, part) => sum + part.points, 0)).toBe(score.healthScore);
    }
  });

  it("is the one source for the dashboard and the score page", () => {
    const root = process.cwd();
    for (const file of ["src/app/app/dashboard/dashboard-client.tsx", "src/components/daily-detail/score-detail.tsx"]) {
      const source = readFileSync(join(root, file), "utf8");
      expect(source).toContain("useTodayScore(");
      expect(source).not.toMatch(/calculateHealthScore\(/);
    }
  });
});
