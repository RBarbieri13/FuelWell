import { describe, expect, it } from "vitest";
import { SAMPLE_TARGETS } from "@/lib/fuelwell-data";
import { buildRangeDays, milestones, previewHistorySource } from "@/lib/progress-view";

const TODAY = "2026-12-07";
const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
const metRule = (protein: number, target: number) => protein >= target * 0.95;

describe("Progress: Protein target met agrees with the days behind it", () => {
  it("counts the sample user's sample days against the sample user's own target", () => {
    for (const range of [7, 30, 90] as const) {
      const days = buildRangeDays({ today: TODAY, days: range, todayTotals: zero, todayMealCount: 0, history: { kind: "sample" } });
      const result = milestones({ days, weights: [], proteinTarget: SAMPLE_TARGETS.protein });
      const expected = days.filter((day) => metRule(day.protein, SAMPLE_TARGETS.protein)).length;
      expect(result.protein).toEqual({ met: expected, of: range });
      expect(result.protein.met).toBeGreaterThan(0);
      expect(result.protein.met).toBeLessThan(range);
    }
  });

  it("gives a new preview user no sample figure, only their own empty days", () => {
    const days = buildRangeDays({
      today: TODAY,
      days: 30,
      todayTotals: zero,
      todayMealCount: 0,
      history: previewHistorySource(true, []),
    });
    expect(days.filter((day) => day.source === "sample")).toEqual([]);
    expect(milestones({ days, weights: [], proteinTarget: 150 }).protein).toEqual({ met: 0, of: 30 });
  });

  it("counts a member's own days, today included", () => {
    const own = (date: string, protein: number) => ({ date, calories: 1800, protein, carbs: 180, fat: 60, mealCount: 3 });
    const days = buildRangeDays({
      today: TODAY,
      days: 7,
      todayTotals: { calories: 1500, protein: 150, carbs: 150, fat: 50 },
      todayMealCount: 2,
      history: { kind: "account", days: [own("2026-12-06", 160), own("2026-12-05", 140), own("2026-12-03", 142.5), own("2026-11-20", 200)] },
    });
    expect(milestones({ days, weights: [], proteinTarget: 150 }).protein).toEqual({ met: 3, of: 7 });
  });
});
