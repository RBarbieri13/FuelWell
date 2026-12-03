import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import "@/lib/coach/tools";
import { getTool, toAnthropicTools } from "@/lib/coach/registry";
import { ArtifactRenderer } from "@/components/coach/artifacts";
import { describeMealMacroSource, resolveCustomMealMacroSource, type CoachTurnFacts } from "@/lib/coach/meal-macro-source";
import { nutritionSourceLabel } from "@/lib/fuelwell-data";
import type { ArtifactSpec, CoachDaySnapshot, CoachMutation } from "@/lib/coach/types";
import { makeCtx } from "./helpers";

const macros = { name: "Lasagna", kcal: 620, protein: 32, carbs: 48, fat: 30, meal_slot: "dinner" };
const STATED: CoachTurnFacts = { hasImage: false, userText: "Log lasagna for dinner: 620 calories, 32g protein, 48g carbs, 30g fat" };
const PHOTO: CoachTurnFacts = { hasImage: true, userText: "log this for dinner" };

async function runMealTool(name: string, input: Record<string, unknown>, turn?: CoachTurnFacts, snapshot: Partial<CoachDaySnapshot> = {}) {
  const tool = getTool(name)!;
  const { ctx } = makeCtx(snapshot);
  const result = await tool.run(tool.schema.parse(input), { ...ctx, turn });
  const add = result.mutations?.find((mutation): mutation is Extract<CoachMutation, { kind: "add_meal" }> => mutation.kind === "add_meal");
  const impact = (result.artifact as unknown as { goalImpact: { confidence: string; source: string; sourceNote: string } }).goalImpact;
  const card = renderToStaticMarkup(createElement(ArtifactRenderer, { artifact: result.artifact as ArtifactSpec, onAction: () => {} }));
  return { source: add?.meal.items[0].nutritionSource, result, impact, card, model: JSON.stringify(result.modelResult) };
}

const logCustomMeal = (extra: Record<string, unknown> = {}, turn?: CoachTurnFacts, snapshot?: Partial<CoachDaySnapshot>) =>
  runMealTool("log_custom_meal", { ...macros, ...extra }, turn, snapshot);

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
    const { source, result } = await logCustomMeal({ macros_source: "user_stated" }, STATED);
    expect(source).toBe("manual");
    expect(JSON.stringify(result.modelResult)).toContain("manual");
  });

  it("reports estimate confidence to the model for an estimate", async () => {
    const { result } = await logCustomMeal();
    expect(JSON.stringify(result.modelResult)).toContain("estimate");
    expect(JSON.stringify(result.modelResult)).not.toContain('"confidence":"manual"');
  });
});

describe("PRD-01.06 the logged-meal card and the tool result state the real macro source", () => {
  const DATABASE = "Macro source: FuelWell food database.";
  const USER = "Macro source: user-entered.";
  const DESCRIPTION = "Macro source: estimate from your description; review before relying on it.";
  const PHOTO_NOTE = "Macro source: estimate from your photo; review before relying on it.";

  it("one function gives each source its stored label, badge and sentence", () => {
    expect(describeMealMacroSource("database")).toEqual({
      source: "database", nutritionSource: "food_database", confidence: "database", dataSource: "database", note: DATABASE,
    });
    expect(describeMealMacroSource("user_stated")).toEqual({
      source: "user_stated", nutritionSource: "manual", confidence: "manual", dataSource: "user_entered", note: USER,
    });
    expect(describeMealMacroSource("description_estimate")).toEqual({
      source: "description_estimate", nutritionSource: "description_estimate", confidence: "estimate", dataSource: "estimate", note: DESCRIPTION,
    });
    expect(describeMealMacroSource("photo_estimate")).toEqual({
      source: "photo_estimate", nutritionSource: "photo_estimate", confidence: "estimate", dataSource: "estimate", note: PHOTO_NOTE,
    });
  });

  it.each([
    ["database match", "log_meal", { food_id: "chicken breast", portion: 140, meal_slot: "dinner" }, undefined, "food_database", "database", "database", DATABASE, "Verified match"],
    ["user-stated values", "log_custom_meal", { ...macros, macros_source: "user_stated" }, STATED, "manual", "manual", "user_entered", USER, "Manual entry"],
    ["description estimate", "log_custom_meal", { ...macros }, { hasImage: false, userText: "log lasagna for dinner" }, "description_estimate", "estimate", "estimate", DESCRIPTION, "Estimate"],
    ["photo estimate", "log_custom_meal", { ...macros, macros_source: "photo_estimate" }, PHOTO, "photo_estimate", "estimate", "estimate", PHOTO_NOTE, "Estimate"],
  ] as const)("%s", async (_case, tool, input, turn, stored, confidence, dataSource, note, badge) => {
    const { source, impact, card, model, result } = await runMealTool(tool, input, turn);

    expect(source).toBe(stored);
    expect(impact).toMatchObject({ confidence, source: dataSource, sourceNote: note });
    expect((result.modelResult as { meal_goal_impact: unknown }).meal_goal_impact).toEqual(impact);
    expect(model).toContain(note);
    expect(card).toContain(note);
    expect(card).toContain(badge);
    if (confidence === "estimate") {
      for (const shown of [card, model]) {
        expect(shown).not.toMatch(/food database|Verified match|user-entered|Manual entry/);
      }
    }
  });

  it("still states the macro source when a health platform supplies the goal math", async () => {
    const integration = { status: "connected", sourceLabel: "Garmin" } as CoachDaySnapshot["integration"];
    const { impact, card } = await logCustomMeal({ macros_source: "photo_estimate" }, PHOTO, { integration });
    expect(impact.sourceNote).toBe(`${PHOTO_NOTE} Goal math includes Garmin.`);
    expect(card).toContain(PHOTO_NOTE);
  });
});

describe("PRD-01.06 the server decides the macro source, not the model", () => {
  const numbers = { kcal: 620, protein: 32, carbs: 48, fat: 30 };
  const resolve = (declared: "user_stated" | "estimate" | "photo_estimate" | undefined, turn?: CoachTurnFacts) =>
    resolveCustomMealMacroSource({ declared, macros: numbers, turn });

  it("an image turn is a photo estimate whatever the model declares", async () => {
    for (const declared of ["user_stated", "estimate", "photo_estimate", undefined] as const) {
      expect(resolve(declared, { hasImage: true, userText: STATED.userText })).toBe("photo_estimate");
    }
    const { source, impact, card } = await logCustomMeal({ macros_source: "user_stated" }, { hasImage: true, userText: STATED.userText });
    expect(source).toBe("photo_estimate");
    expect(nutritionSourceLabel[source!]).toMatch(/photo estimate/i);
    expect(impact).toMatchObject({ confidence: "estimate", source: "estimate" });
    expect(card).toContain("estimate from your photo");
    expect(card).not.toMatch(/user-entered|Manual entry|food database/);
  });

  it("user stated stands only when every number is in the user's message for the turn", () => {
    expect(resolve("user_stated", STATED)).toBe("user_stated");
    expect(resolve("user_stated", { hasImage: false, userText: "620 kcal, 32 protein, 48 carbs, 30.0 fat" })).toBe("user_stated");
    // No request facts at all, calories only, and digits inside a larger number.
    expect(resolve("user_stated")).toBe("description_estimate");
    expect(resolve("user_stated", { hasImage: false, userText: "I ate a 620 calorie lasagna for dinner" })).toBe("description_estimate");
    expect(resolve("user_stated", { hasImage: false, userText: "1620 calories, 132g protein, 148 carbs, 130 fat" })).toBe("description_estimate");
    expect(resolve("user_stated", { hasImage: false, userText: "620 32 48 and 1,030 fat" })).toBe("description_estimate");
    // Bare numbers after the calories are stated for no macro; the same numbers with their words are.
    expect(resolveCustomMealMacroSource({
      declared: "user_stated", macros: { ...numbers, kcal: 1620 }, turn: { hasImage: false, userText: "1,620 calories 32 48 30" },
    })).toBe("description_estimate");
    expect(resolveCustomMealMacroSource({
      declared: "user_stated", macros: { ...numbers, kcal: 1620 }, turn: { hasImage: false, userText: "1,620 calories, 32g protein, 48g carbs, 30g fat" },
    })).toBe("user_stated");
  });

  it("an omitted or estimate declaration is an estimate, and the model may still say photo", () => {
    expect(resolve(undefined, STATED)).toBe("description_estimate");
    expect(resolve("estimate", STATED)).toBe("description_estimate");
    expect(resolve("photo_estimate", { hasImage: false, userText: "log that" })).toBe("photo_estimate");
  });

  it("does not make the model declare a source, and stores an estimate when it is omitted", async () => {
    const exported = toAnthropicTools().find((tool) => tool.name === "log_custom_meal")!.input_schema as { required: string[]; properties: Record<string, unknown> };
    expect(exported.properties).toHaveProperty("macros_source");
    expect(exported.required).toEqual(["name", "kcal", "protein", "carbs", "fat", "meal_slot"]);

    const { source, impact } = await logCustomMeal({}, STATED);
    expect(source).toBe("description_estimate");
    expect(impact.confidence).toBe("estimate");
  });
});
