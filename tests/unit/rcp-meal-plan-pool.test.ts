import { describe, expect, it } from "vitest";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import type { ToolRunResult } from "@/lib/coach/types";
import { mealPlanPool } from "@/lib/coach/tools/recipe-tools";
import { HIGH_PROTEIN_GRAMS, applyRecipeFilters, recipeMatchesDiet, type Recipe } from "@/lib/recipes-data";
import { makeCtx } from "./helpers";

const SLOTS: Array<[Recipe["meal"], Recipe["meal"][]]> = [
  ["Breakfast", ["Snack"]],
  ["Lunch", ["Dinner"]],
  ["Dinner", ["Lunch"]],
  ["Snack", ["Breakfast"]],
];

describe("meal plan pool with High protein and Low carb saved", () => {
  for (const [meal, fallback] of SLOTS) {
    it(`always has ${meal} recipes, relaxing to the closest only when nothing meets both`, () => {
      const pool = mealPlanPool(meal, fallback, ["high-protein", "low-carb"], []);
      expect(pool.recipes.length).toBeGreaterThan(0);
      if (!pool.relaxed) {
        expect(pool.recipes.every((r) => recipeMatchesDiet(r, "high-protein") && recipeMatchesDiet(r, "low-carb"))).toBe(true);
      } else {
        expect(pool.recipes.every((r) => r.meal === meal)).toBe(true);
        const proteins = pool.recipes.map((r) => r.perServing.protein);
        expect(proteins).toEqual([...proteins].sort((a, b) => b - a));
        expect(pool.recipes.some((r) => recipeMatchesDiet(r, "high-protein") || recipeMatchesDiet(r, "low-carb"))).toBe(true);
      }
    });
  }

  it("never relaxes allergies", () => {
    for (const [meal, fallback] of SLOTS) {
      const pool = mealPlanPool(meal, fallback, ["high-protein", "low-carb"], ["milk"]);
      expect(applyRecipeFilters(pool.recipes, [], ["milk"])).toHaveLength(pool.recipes.length);
    }
  });

  it("keeps the strict pool when every diet can be met", () => {
    const pool = mealPlanPool("Lunch", ["Dinner"], ["high-protein"], []);
    expect(pool.relaxed).toBe(false);
    expect(pool.recipes.every((r) => r.perServing.protein >= HIGH_PROTEIN_GRAMS)).toBe(true);
  });

  it("generate_meal_plan builds a plan and says which slots were relaxed", async () => {
    const { ctx } = makeCtx();
    ctx.snapshot.preferences.diets = ["high-protein", "low-carb"];
    const result = (await getTool("generate_meal_plan")!.run({ days: 3 }, ctx)) as ToolRunResult;
    const model = result.modelResult as { error?: string; summary: string; relaxedDietSlots?: string[]; days: unknown[] };
    expect(model.error).toBeUndefined();
    expect(model.days).toHaveLength(3);
    expect(model.relaxedDietSlots?.length ?? 0).toBeGreaterThan(0);
    expect(model.summary).toContain("closest matches");
  });
});
