import { describe, expect, it } from "vitest";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { nutritionSourceLabel } from "@/lib/fuelwell-data";
import type { CoachMutation } from "@/lib/coach/types";
import { makeCtx } from "./helpers";

const macros = { name: "Lasagna", kcal: 620, protein: 32, carbs: 48, fat: 30, meal_slot: "dinner" };

async function logCustomMeal(extra: Record<string, unknown> = {}) {
  const tool = getTool("log_custom_meal")!;
  const { ctx } = makeCtx();
  const result = await tool.run(tool.schema.parse({ ...macros, ...extra }), ctx);
  const add = result.mutations?.find((mutation): mutation is Extract<CoachMutation, { kind: "add_meal" }> => mutation.kind === "add_meal");
  return { source: add?.meal.items[0].nutritionSource, result };
}

describe("PRD-01.06 Coach custom meal labels the origin of its macros", () => {
  it("labels macros as an estimate unless the user stated them", async () => {
    const { source } = await logCustomMeal();
    expect(source).toBe("description_estimate");
    expect(nutritionSourceLabel[source!]).toMatch(/estimate/i);
    expect(nutritionSourceLabel[source!]).not.toMatch(/manual|entered/i);
  });

  it("labels photo-derived macros as a photo estimate", async () => {
    const { source } = await logCustomMeal({ macros_source: "photo_estimate" });
    expect(source).toBe("photo_estimate");
    expect(nutritionSourceLabel[source!]).toMatch(/photo estimate/i);
  });

  it("keeps the manual label only when the user typed the numbers", async () => {
    const { source, result } = await logCustomMeal({ macros_source: "user_stated" });
    expect(source).toBe("manual");
    expect(JSON.stringify(result.modelResult)).toContain("manual");
  });

  it("reports estimate confidence to the model for an estimate", async () => {
    const { result } = await logCustomMeal();
    expect(JSON.stringify(result.modelResult)).toContain("estimate");
    expect(JSON.stringify(result.modelResult)).not.toContain('"confidence":"manual"');
  });
});
