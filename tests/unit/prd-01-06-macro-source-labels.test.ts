import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { ArtifactRenderer } from "@/components/coach/artifacts";
import { ConfirmCard } from "@/components/coach/artifacts/ConfirmCard";
import {
  describeMealMacroSource, describeStoredMacroSource, resolveCustomMealMacroSource, resolveEditedMealMacroSource,
  type CoachTurnFacts,
} from "@/lib/coach/meal-macro-source";
import { photoReviewCardInput, photoReviewPrompt, photoReviewTarget } from "@/lib/coach/photo-review";
import { nutritionSourceLabel, nutritionSources, type MealRecord } from "@/lib/fuelwell-data";
import type { ArtifactSpec, CoachMutation } from "@/lib/coach/types";
import { makeCtx } from "./helpers";

const TYPED: CoachTurnFacts = { hasImage: false, userText: "log it" };
const PHOTO_TURN: CoachTurnFacts = { hasImage: true, userText: "log this" };
const PHOTO_NOTE = "Macro source: estimate from your photo; review before relying on it.";

async function run(name: string, input: Record<string, unknown>, turn?: CoachTurnFacts) {
  const tool = getTool(name)!;
  const { ctx } = makeCtx();
  const result = await tool.run(tool.schema.parse(input), { ...ctx, turn });
  const add = result.mutations?.find((mutation): mutation is Extract<CoachMutation, { kind: "add_meal" }> => mutation.kind === "add_meal");
  const impact = (result.artifact as unknown as { goalImpact?: { confidence: string; source: string; sourceNote: string } }).goalImpact;
  const card = renderToStaticMarkup(createElement(ArtifactRenderer, { artifact: result.artifact as ArtifactSpec, onAction: () => {} }));
  return { stored: add?.meal.items[0].nutritionSource, impact, card, model: JSON.stringify(result.modelResult) };
}

describe("PRD-01.06 log_meal shows the label of the source it stores", () => {
  it("a generated food is stored and shown as an estimate, never as database data", async () => {
    const { stored, impact, card, model } = await run("log_meal", { food_id: "Chicken breast, roasted", portion: 150, meal_slot: "dinner" }, TYPED);

    expect(stored).toBe("generated_food_estimate");
    expect(describeMealMacroSource("generated_estimate")).toEqual({
      source: "generated_estimate", nutritionSource: "generated_food_estimate", confidence: "estimate", dataSource: "estimate",
      note: "Macro source: FuelWell estimate for this food; review before relying on it.",
    });
    expect(impact).toMatchObject({ confidence: "estimate", source: "estimate", sourceNote: "Macro source: FuelWell estimate for this food; review before relying on it." });
    expect(card).toContain("Estimate");
    for (const shown of [card, model]) expect(shown).not.toMatch(/food database|Verified match/);
  });

  it("a curated food is still database data", async () => {
    const { stored, impact, card } = await run("log_meal", { food_id: "chicken breast", portion: 150, meal_slot: "dinner" }, TYPED);
    expect(stored).toBe("food_database");
    expect(impact?.sourceNote).toBe("Macro source: FuelWell food database.");
    expect(card).toContain("Verified match");
  });

  it.each([
    ["log_meal", { food_id: "chicken breast", portion: 150, meal_slot: "dinner" }],
    ["log_meal", { food_id: "Chicken breast, roasted", portion: 150, meal_slot: "dinner" }],
    ["log_recipe_as_meal", { recipe_id: "greek-yogurt-power-bowl", meal_slot: "breakfast" }],
  ])("%s %j on an image turn is a photo estimate in the item, the card and the tool result", async (name, input) => {
    const { stored, impact, card, model } = await run(name, input, PHOTO_TURN);

    expect(stored).toBe("photo_estimate");
    expect(impact).toMatchObject({ confidence: "estimate", source: "estimate", sourceNote: PHOTO_NOTE });
    expect(card).toContain(PHOTO_NOTE);
    expect(model).toContain("photo_estimate");
    for (const shown of [card, model]) expect(shown).not.toMatch(/food database|Verified match|user-entered|Manual entry/);
  });

  it("a recipe logged with no image keeps its recipe source and its card", async () => {
    const { stored, impact, model } = await run("log_recipe_as_meal", { recipe_id: "greek-yogurt-power-bowl", meal_slot: "breakfast" }, TYPED);
    expect(stored).toBe("recipe_database");
    expect(impact).toBeUndefined();
    expect(model).not.toContain("macro_source");
  });
});

describe("PRD-01.06 user stated needs each number next to its macro", () => {
  const numbers = { kcal: 500, protein: 30, carbs: 50, fat: 20 };
  const resolve = (userText: string, macros = numbers) =>
    resolveCustomMealMacroSource({ declared: "user_stated", macros, turn: { hasImage: false, userText } });

  it("numbers that only happen to appear in the message are not the user's macros", () => {
    // Clock time, counts and millilitres that match the model's four numbers by value.
    expect(resolve("at 5:30 I ate 50 fries, 20 nuggets and 500 ml cola")).toBe("description_estimate");
    expect(resolve("500 30 50 20")).toBe("description_estimate");
    expect(resolve("500 calories and then 30 50 20")).toBe("description_estimate");
    expect(resolve("500 calories, 30 minutes later 50 chips and 20 grapes")).toBe("description_estimate");
    // The right words with other numbers.
    expect(resolve("520 calories, 30g protein, 50g carbs, 20g fat")).toBe("description_estimate");
    expect(resolve("1500 calories, 130g protein, 150g carbs, 120g fat")).toBe("description_estimate");
  });

  it.each([
    "500 calories, 30g protein, 50g carbs, 20g fat",
    "500 kcal 30 g protein 50 g carbs 20 g fat",
    "It was 500 cal with 30 grams of protein, 50 grams of carbohydrates and 20 grams of fat",
    "calories: 500, protein: 30, carbs: 50, fat: 20",
    "Calories 500\nProtein 30g\nCarbs 50g\nFat 20g",
    "a 500-calorie bowl: protein 30, carb 50, fat 20.0",
  ])("stated in the message: %s", (text) => {
    expect(resolve(text)).toBe("user_stated");
  });

  it("a number that belongs to the next macro word is not taken for the one before", () => {
    // Read number-first this is 30 g carbs and no protein figure at all.
    expect(resolve("500 calories, protein 30g carbs, 50 carbs, 20 fat")).toBe("description_estimate");
    expect(resolve("1,500 calories, 30g protein, 50g carbs, 20g fat", { ...numbers, kcal: 1500 })).toBe("user_stated");
  });

  it("an edit is user stated only for the numbers that change", () => {
    const edit = (userText: string, changed: Record<string, number>, hasImage = false) =>
      resolveEditedMealMacroSource({ changed, turn: { hasImage, userText } });
    expect(edit("change it to 900 calories", { kcal: 900 })).toBe("user_stated");
    expect(edit("change it to 900 calories", { kcal: 900, protein: 60 })).toBe("description_estimate");
    expect(edit("it was bigger, 900", { kcal: 900 })).toBe("description_estimate");
    expect(edit("change it to 900 calories", { kcal: 900 }, true)).toBe("photo_estimate");
    expect(resolveEditedMealMacroSource({ changed: { kcal: 900 } })).toBe("description_estimate");
  });
});

describe("PRD-01.06 every stored source has one label", () => {
  it("a stored source in the table gets its row, any other keeps its own name", () => {
    expect(describeStoredMacroSource("photo_estimate")).toEqual(describeMealMacroSource("photo_estimate"));
    expect(describeStoredMacroSource("manual")).toEqual(describeMealMacroSource("user_stated"));
    expect(describeStoredMacroSource("food_database")).toEqual(describeMealMacroSource("database"));
    expect(describeStoredMacroSource("recipe_database")).toMatchObject({ confidence: "estimate", note: "Macro source: Recipe database estimate." });
    expect(describeStoredMacroSource(undefined)).toMatchObject({ confidence: "estimate", note: "Macro source: not recorded." });
    for (const source of nutritionSources) {
      const label = describeStoredMacroSource(source);
      expect(label.nutritionSource).toBe(source);
      // Nothing that is an estimate by name can show as a verified match or a manual entry.
      if (/estimate/i.test(nutritionSourceLabel[source])) expect(label.confidence).toBe("estimate");
    }
  });
});

describe("PRD-01.06 the review card states the foods, the portions and the four numbers", () => {
  const meal: MealRecord = {
    id: "meal-1", mealType: "lunch", name: "Plate", loggedAt: "2026-12-03T12:00:00.000Z",
    items: [
      { id: "a", name: "Chicken breast, grilled (150 g)", servings: 1, nutritionSource: "photo_estimate", calories: 248, protein: 46.5, carbs: 0, fat: 5.4 },
      { id: "b", name: "Rice bowl", servings: 1.5, nutritionSource: "photo_estimate", calories: 390, protein: 7.5, carbs: 84, fat: 1.5 },
    ],
  };

  it("lists each food with its portion, calories, protein, carbs and fat", () => {
    expect(photoReviewPrompt(meal)).toBe(
      "Save this photo estimate to lunch? Chicken breast, grilled (150 g): 248 kcal, 46.5 g protein, 0 g carbs, 5.4 g fat; "
      + "Rice bowl (1.5 servings): 390 kcal, 7.5 g protein, 84 g carbs, 1.5 g fat. "
      + "These numbers are estimated from your photo, so check them before you save.",
    );
  });

  it("signs everything that is stored or shown, and nothing that changes from run to run", () => {
    const target = photoReviewTarget("2026-12-03", meal);
    const again = photoReviewTarget("2026-12-03", { ...meal, id: "meal-2", loggedAt: "later", items: meal.items.map((item) => ({ ...item, id: `${item.id}-2` })) });
    expect(again).toEqual(target);
    for (const change of [
      { mealType: "dinner" as const }, { name: "Other" },
      { items: [{ ...meal.items[0], calories: 249 }, meal.items[1]] },
      { items: [{ ...meal.items[0], nutritionSource: "food_database" as const }, meal.items[1]] },
      { items: [meal.items[0], { ...meal.items[1], servings: 2 }] },
      { items: [meal.items[0]] },
    ]) {
      expect(photoReviewTarget("2026-12-03", { ...meal, ...change })).not.toEqual(target);
    }
    expect(photoReviewTarget("2026-12-04", meal)).not.toEqual(target);
  });

  it("renders in the confirm card with the photo wording and no claim of typed or database numbers", () => {
    const input = photoReviewCardInput("log_custom_meal", { name: "Lasagna", kcal: 620, protein: 32, carbs: 48, fat: 30, meal_slot: "dinner", macros_source: "user_stated" }, meal);
    expect(input).toMatchObject({ macros_source: "photo_estimate" });
    expect(photoReviewCardInput("log_meal", { food_id: "chicken breast", portion: 150 }, meal)).toEqual({ food_id: "chicken breast", portion: 150 });

    const onAction = vi.fn();
    const markup = renderToStaticMarkup(createElement(ConfirmCard, { toolName: "log_custom_meal", input, prompt: photoReviewPrompt(meal), token: "t", onAction }));
    expect(markup).toContain("Save this photo estimate to lunch?");
    expect(markup).toContain("248 kcal, 46.5 g protein, 0 g carbs, 5.4 g fat");
    expect(markup).toContain("Photo estimate");
    expect(markup).toContain("Dismiss");
    expect(markup).not.toMatch(/user_stated|user-entered|Manual entry|Verified match|food database/);
  });

  it("keeps Yes and Cancel outside the part of the card that scrolls, so a long card cannot push them off screen", () => {
    const markup = renderToStaticMarkup(createElement(ConfirmCard, {
      toolName: "log_custom_meal", input: { name: "Plate" }, prompt: photoReviewPrompt(meal), token: "t", onAction: () => {},
    }));
    const [before, buttons] = markup.split("fw-artifact-actions");
    const scrolling = before.slice(before.indexOf('role="region"'));

    expect(before).toContain('role="region"');
    expect(scrolling).toContain("overflow-y-auto");
    expect(scrolling).toContain("Save this photo estimate to lunch?");
    expect(scrolling).toContain("Plate");
    // Every element opened inside the scrolling part is closed again before the buttons:
    // what is still open is the buttons' own two wrappers, less the scrolling part itself.
    expect((scrolling.match(/<div/g) ?? []).length - (scrolling.match(/<\/div>/g) ?? []).length).toBe(1);
    expect(buttons).toContain("Yes, do it");
    expect(buttons).toContain("Dismiss");
    expect(markup).toMatch(/class="relative flex max-h-\[[^"]*flex-col overflow-hidden/);
  });
});
