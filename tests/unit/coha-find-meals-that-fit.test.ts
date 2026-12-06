import { describe, expect, it } from "vitest";
import { buildCoachVerdict } from "@/lib/fuelwell-data";

describe("Find meals that fit", () => {
  it("opens Recipes with the Fits today facet on", () => {
    const verdict = buildCoachVerdict(
      { calories: 900, protein: 80, carbs: 90, fat: 30 },
      { calories: 2000, protein: 150, carbs: 220, fat: 65 },
      2,
    );
    expect(verdict.action).toBe("Find meals that fit");
    expect(verdict.href).toBe("/app/recipes?fit=1");
  });
});
