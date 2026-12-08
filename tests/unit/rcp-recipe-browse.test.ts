import type { MealType } from "@/lib/fuelwell-data";
import { describe, expect, it } from "vitest";
import { HIGH_PROTEIN_GRAMS, RECIPES, applyRecipeFilters, type Recipe } from "@/lib/recipes-data";
import {
  EMPTY_FACETS,
  bestFitForNextMeal,
  countWith,
  describeClash,
  emptyStateFixes,
  filterRecipes,
  ingredientBaseServings,
  ingredientsForStep,
  matchesGroceryItem,
  parseStepMinutes,
  recipeFit,
  recipeFromGroceryList,
  scaleAmount,
  scaledIngredients,
  scoreRecipe,
  slotShare,
  sortRecipes,
  timeHistogram,
  type BrowseContext,
} from "@/lib/recipe-browse";

const byId = (id: string) => RECIPES.find((recipe) => recipe.id === id) as Recipe;
const LEFT = { calories: 1400, protein: 102, carbs: 152, fat: 50 };
const ctx = (patch: Partial<BrowseContext> = {}): BrowseContext => ({ diets: [], left: LEFT, groceryNames: [], ...patch });

describe("fault 1: High protein filters by a real threshold", () => {
  it("removes recipes under the threshold even though every recipe carries the tag", () => {
    expect(RECIPES.every((recipe) => recipe.diets.includes("high-protein"))).toBe(true);
    const kept = applyRecipeFilters(RECIPES, ["high-protein"], []);
    expect(kept.length).toBeLessThan(RECIPES.length);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((recipe) => recipe.perServing.protein >= HIGH_PROTEIN_GRAMS)).toBe(true);
    expect(RECIPES.filter((recipe) => recipe.perServing.protein >= HIGH_PROTEIN_GRAMS)).toHaveLength(kept.length);
  });
});

describe("fault 3: fit checks what is left across macros", () => {
  const salmon = byId("salmon-rice-plate");
  it("fits when kcal, carbs and fat all fit", () => {
    expect(recipeFit(salmon, LEFT)).toMatchObject({ fits: true, over: [] });
  });
  it("does not fit when fat is over even with calories to spare", () => {
    const fit = recipeFit(salmon, { ...LEFT, fat: 10 });
    expect(fit.fits).toBe(false);
    expect(fit.over).toEqual(["fat"]);
  });
  it("does not fit when carbs are over", () => {
    expect(recipeFit(salmon, { ...LEFT, carbs: 20 }).over).toEqual(["carbs"]);
  });
  it("reports the kcal overage and share", () => {
    const fit = recipeFit(salmon, { ...LEFT, calories: 300 });
    expect(fit.kcalOver).toBe(310);
    expect(Math.round(fit.kcalShare * 100)).toBe(203);
  });
  it("protein over what is left is not a reason to fail", () => {
    expect(recipeFit(salmon, { ...LEFT, protein: 5 }).fits).toBe(true);
  });
  it("the fits facet uses every macro", () => {
    const tightFat = { ...LEFT, fat: 6 };
    const kept = filterRecipes(RECIPES, { ...EMPTY_FACETS, fitsToday: true }, ctx({ left: tightFat }));
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((recipe) => recipe.perServing.fat <= 6)).toBe(true);
  });
});

describe("fault 2: best fit is scored, not the first recipe", () => {
  const evening = new Date(2026, 11, 5, 18, 30);
  it("picks a dinner at dinner time and skips logged or planned titles", () => {
    const skip = new Set(["salmon rice plate"]);
    const pick = bestFitForNextMeal(RECIPES, { left: LEFT, loggedTypes: ["breakfast", "lunch"], skipTitles: skip, now: evening });
    expect(pick).not.toBeNull();
    expect(pick!.slot).toBe("dinner");
    expect(pick!.recipe.meal).toBe("Dinner");
    expect(pick!.recipe.title).not.toBe("Salmon rice plate");
  });
  it("is not simply the first dinner in catalogue order", () => {
    const pick = bestFitForNextMeal(RECIPES, { left: LEFT, loggedTypes: ["breakfast", "lunch"], skipTitles: new Set(), now: evening });
    const scores = RECIPES.filter((recipe) => recipe.meal === "Dinner").map((recipe) => scoreRecipe(recipe, { left: LEFT, loggedTypes: ["breakfast", "lunch"] }, "dinner"));
    expect(scoreRecipe(pick!.recipe, { left: LEFT, loggedTypes: ["breakfast", "lunch"] }, "dinner")).toBe(Math.max(...scores));
  });
  it("returns null when nothing fits", () => {
    const pick = bestFitForNextMeal(RECIPES, { left: { calories: 50, protein: 10, carbs: 5, fat: 1 }, loggedTypes: [], skipTitles: new Set(), now: evening });
    expect(pick).toBeNull();
  });
  it("skips disliked recipes", () => {
    const first = bestFitForNextMeal(RECIPES, { left: LEFT, loggedTypes: ["breakfast", "lunch"], skipTitles: new Set(), now: evening })!;
    const second = bestFitForNextMeal(RECIPES, { left: LEFT, loggedTypes: ["breakfast", "lunch"], skipTitles: new Set(), dislikes: [first.recipe.id], now: evening })!;
    expect(second.recipe.id).not.toBe(first.recipe.id);
  });
  it("prefers protein when kcal are equally close", () => {
    const base = byId("salmon-rice-plate");
    const lean = { ...base, id: "a", perServing: { ...base.perServing, protein: 20 } };
    const rich = { ...base, id: "b", perServing: { ...base.perServing, protein: 45 } };
    const sc = { left: LEFT, loggedTypes: ["breakfast", "lunch"] as const };
    expect(scoreRecipe(rich, { ...sc, loggedTypes: [...sc.loggedTypes] })).toBeGreaterThan(scoreRecipe(lean, { ...sc, loggedTypes: [...sc.loggedTypes] }));
  });
  it("dinner with only a snack to go takes most of what is left", () => {
    expect(slotShare("dinner", ["breakfast", "lunch"])).toBeCloseTo(0.33 / 0.43, 3);
    expect(slotShare("snack", ["breakfast", "lunch", "dinner"])).toBe(1);
  });
  it("best fit sort ranks by score, other sorts by field", () => {
    const list = RECIPES.slice(0, 40);
    const sc = { left: LEFT, loggedTypes: [] as MealType[], now: new Date(2026, 11, 5, 12, 0) };
    const slotScore = (recipe: Recipe) => scoreRecipe(recipe, sc, "lunch") * (recipe.meal === "Lunch" ? 1 : 0.6);
    const best = sortRecipes(list, "best", sc).filter((recipe) => slotScore(recipe) > 0);
    for (let i = 1; i < best.length; i += 1) {
      expect(slotScore(best[i - 1])).toBeGreaterThanOrEqual(slotScore(best[i]));
    }
    const quick = sortRecipes(list, "quick", sc);
    expect(quick[0].minutes).toBe(Math.min(...list.map((recipe) => recipe.minutes)));
  });
});

describe("facets and counts", () => {
  it("combines meal, time and protein", () => {
    const facets = { ...EMPTY_FACETS, meal: "Dinner" as const, maxMinutes: 30, minProtein: 35 };
    const kept = filterRecipes(RECIPES, facets, ctx());
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((r) => r.meal === "Dinner" && r.minutes <= 30 && r.perServing.protein >= 35)).toBe(true);
    expect(countWith(RECIPES, facets, ctx(), { maxMinutes: null })).toBeGreaterThanOrEqual(kept.length);
  });
  it("histogram covers every recipe once", () => {
    expect(timeHistogram(RECIPES).reduce((sum, bin) => sum + bin.count, 0)).toBe(RECIPES.length);
  });
  it("collections filter by tag", () => {
    const kept = filterRecipes(RECIPES, { ...EMPTY_FACETS, collection: "no-cook" }, ctx());
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((recipe) => recipe.tags.includes("no cook"))).toBe(true);
  });
});

describe("empty state fixes", () => {
  it("names the clash and offers counted one-change fixes", () => {
    const facets = { ...EMPTY_FACETS, meal: "Dinner" as const, minProtein: 35, maxMinutes: 30 };
    const c = ctx({ diets: ["low-carb"] });
    expect(filterRecipes(RECIPES, facets, c)).toHaveLength(0);
    const fixes = emptyStateFixes(RECIPES, RECIPES, facets, c, "");
    expect(fixes.length).toBeGreaterThan(0);
    expect(fixes.length).toBeLessThanOrEqual(3);
    for (const fix of fixes) {
      const count = countWith(RECIPES, facets, c, fix.patch, fix.diets ?? c.diets);
      expect(count).toBe(fix.count);
      expect(count).toBeGreaterThan(0);
    }
    expect(describeClash(facets, c.diets, "")).toBe("No low carb dinner ready in 30 min has 35g of protein.");
    expect(fixes.map((fix) => [fix.label, fix.count])).toEqual([["Remove Low carb", 128], ["Switch to lunch", 53], ["Lower protein to 30g", 1]]);
  });
});

describe("empty state with no single fix", () => {
  it("offers nothing when every one-change fix still shows 0", () => {
    const facets = { ...EMPTY_FACETS, meal: "Dinner" as const, minProtein: 40, maxMinutes: 15 };
    expect(emptyStateFixes(RECIPES, RECIPES, facets, ctx({ diets: ["low-carb"] }), "")).toEqual([]);
  });
});

describe("grocery matching", () => {
  it("matches the whole normalised name only", () => {
    expect(matchesGroceryItem("Broccoli florets", "broccoli florets")).toBe(true);
    expect(matchesGroceryItem("Cherry tomatoes, halved", "Cherry tomato")).toBe(true);
    expect(matchesGroceryItem("Salmon fillet", "Salmon fillets")).toBe(true);
    expect(matchesGroceryItem("Sesame seeds", "SESAME SEED")).toBe(true);
    expect(matchesGroceryItem("Soy-ginger glaze", "Soy Ginger Glaze")).toBe(true);
    expect(matchesGroceryItem("Butter", "Peanut butter")).toBe(false);
    expect(matchesGroceryItem("Chicken thighs", "Chicken breast")).toBe(false);
    expect(matchesGroceryItem("Rice", "Rice vinegar")).toBe(false);
    expect(matchesGroceryItem("Milk", "Coconut milk")).toBe(false);
    expect(matchesGroceryItem("Oil", "Olive oil")).toBe(false);
    expect(matchesGroceryItem("Salmon fillet", "Salmon")).toBe(false);
    expect(matchesGroceryItem("Cooked jasmine rice", "Ice")).toBe(false);
  });
  it("a recipe is from your list when two of its ingredients are on it", () => {
    const salmon = byId("salmon-rice-plate");
    expect(recipeFromGroceryList(salmon, ["Salmon fillets", "Broccoli florets", "Milk"])).toBe(true);
    expect(recipeFromGroceryList(salmon, ["Salmon fillets", "Rice"])).toBe(false);
  });
});

describe("serving scaling", () => {
  it("scales counts, grams and fractions and leaves to taste", () => {
    expect(scaleAmount("2 x 150 g", 2)).toBe("4 x 150 g");
    expect(scaleAmount("260 g", 2)).toBe("520 g");
    expect(scaleAmount("3 tbsp", 2)).toBe("6 tbsp");
    expect(scaleAmount("1/2", 2)).toBe("1");
    expect(scaleAmount("1/2 tsp", 0.5)).toBe("1/4 tsp");
    expect(scaleAmount("3/4 cup", 2)).toBe("1 1/2 cup");
    expect(scaleAmount("to taste", 3)).toBe("to taste");
    expect(scaleAmount("1 serving", 2)).toBe("2 servings");
    expect(scaleAmount("1 L", 0.5)).toBe("0.5 L");
  });
  it("curated recipes list the batch, seeded ones a serving", () => {
    const salmon = byId("salmon-rice-plate");
    expect(ingredientBaseServings(salmon)).toBe(2);
    expect(scaledIngredients(salmon, 4)[1].amount).toBe("520 g");
    const seeded = RECIPES.find((recipe) => recipe.tags.includes("seeded"))!;
    expect(ingredientBaseServings(seeded)).toBe(1);
  });
});

describe("cook view parsing", () => {
  it("reads the first time in a step", () => {
    expect(parseStepMinutes("Roast salmon at 200°C for 12 minutes.")).toBe(12);
    expect(parseStepMinutes("Cook small cakes on a nonstick pan, 2 minutes per side.")).toBe(2);
    expect(parseStepMinutes("Steam broccoli until bright green.")).toBeNull();
  });
  it("finds the ingredients a step names", () => {
    const salmon = byId("salmon-rice-plate");
    expect(ingredientsForStep(salmon.steps[1], salmon.ingredients).map((i) => i.item)).toEqual(["Broccoli florets"]);
    expect(ingredientsForStep(salmon.steps[2], salmon.ingredients).map((i) => i.item)).toEqual([
      "Salmon fillet",
      "Cooked jasmine rice",
      "Broccoli florets",
    ]);
  });
});

describe("best fit sort when little is left", () => {
  it("puts recipes that fit first, then the ones least over", () => {
    const left = { calories: 300, protein: 40, carbs: 60, fat: 20 };
    const sorted = sortRecipes(RECIPES, "best", { left, loggedTypes: ["breakfast", "lunch"] });
    const fits = sorted.filter((recipe) => recipeFit(recipe, left).fits).length;
    expect(sorted.slice(0, fits).every((recipe) => recipeFit(recipe, left).fits)).toBe(true);
    const over = sorted.slice(fits).map((recipe) => recipeFit(recipe, left).kcalOver);
    expect(over).toEqual([...over].sort((a, b) => a - b));
  });
});

describe("best fit sort follows the next open meal", () => {
  it("ranks dinners first in the evening with breakfast and lunch logged", () => {
    const left = { calories: 1400, protein: 102, carbs: 152, fat: 50 };
    const evening = new Date(2026, 11, 5, 19, 0);
    const sorted = sortRecipes(RECIPES, "best", { left, loggedTypes: ["breakfast", "lunch"], now: evening });
    expect(sorted.slice(0, 12).every((recipe) => recipe.meal === "Dinner")).toBe(true);
  });
  it("ranks breakfasts first in the morning", () => {
    const left = { calories: 2000, protein: 140, carbs: 220, fat: 70 };
    const morning = new Date(2026, 11, 5, 8, 0);
    const sorted = sortRecipes(RECIPES, "best", { left, loggedTypes: [], now: morning });
    expect(sorted.slice(0, 12).every((recipe) => recipe.meal === "Breakfast")).toBe(true);
  });
});

describe("empty state sentence", () => {
  it("reads naturally for a search with no other filters", () => {
    expect(describeClash(EMPTY_FACETS, [], "zzzzqqq")).toBe('No recipe matches "zzzzqqq".');
    expect(describeClash({ ...EMPTY_FACETS, meal: "Dinner" }, ["low-carb"], "")).toBe("No low carb dinner matches these filters.");
    expect(describeClash({ ...EMPTY_FACETS, maxMinutes: 15 }, [], "tofu")).toBe('No recipe matching "tofu" ready in 15 min.');
  });
});
