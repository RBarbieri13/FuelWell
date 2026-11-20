import { describe, expect, it } from "vitest";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { FOOD_COUNT, FOOD_DATABASE, resolveFood, searchFoods } from "@/lib/food-database";
import { RECIPE_COUNT, RECIPES, applyRecipeFilters, recipeNutritionSource, searchRecipes } from "@/lib/recipes-data";
import { WORKOUT_COUNT, searchWorkouts, workouts } from "@/lib/workout-library";
import type { ToolRunResult } from "@/lib/coach/types";
import { makeCtx } from "./helpers";

describe("seed data verifier", () => {
  it("meets minimum seed counts", () => {
    expect(FOOD_COUNT).toBeGreaterThanOrEqual(1000);
    expect(RECIPE_COUNT).toBeGreaterThanOrEqual(250);
    expect(WORKOUT_COUNT).toBeGreaterThanOrEqual(300);
  });

  it("keeps generated workout identifiers unique for stable app routes and React keys", () => {
    const ids = workouts.map((workout) => workout.id);
    expect(new Set(ids).size).toBe(ids.length);
    const titles = workouts.map((workout) => workout.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("checks unique catalog names, serving units and plausible per-100 nutrient ranges", () => {
    const names = FOOD_DATABASE.map(food => food.name.trim().toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(FOOD_DATABASE.map(food => food.id)).size).toBe(FOOD_DATABASE.length);
    for (const food of FOOD_DATABASE) {
      expect(["g", "ml"], food.name).toContain(food.servingUnit);
      expect(food.commonServings.length, food.name).toBeGreaterThan(0);
      expect(food.commonServings.every(portion => portion.amount > 0 && portion.label.trim()), food.name).toBe(true);
      expect(food.per100.kcal, food.name).toBeGreaterThanOrEqual(0);
      expect(food.per100.kcal, food.name).toBeLessThanOrEqual(900);
      for (const value of [food.per100.protein, food.per100.carbs, food.per100.fat, food.per100.fiber]) {
        expect(value >= 0 && value <= 100, food.name).toBe(true);
      }
    }
    expect(resolveFood("expanded_ingredients-chicken-breast-grilled")?.name).toBe("Chicken breast, grilled");
  });

  it("checks recipe identifiers, portions, sources and disclosed ingredient allergens", () => {
    expect(new Set(RECIPES.map(recipe => recipe.id)).size).toBe(RECIPES.length);
    expect(new Set(RECIPES.map(recipe => recipe.title.toLowerCase())).size).toBe(RECIPES.length);
    for (const recipe of RECIPES) {
      expect(recipe.ingredients.every(row => row.item && row.amount) && recipe.servings > 0, recipe.id).toBe(true);
      expect(Object.values(recipe.perServing).every(value => Number.isFinite(value) && value >= 0), recipe.id).toBe(true);
      const ingredients = recipe.ingredients.map(row => row.item).join(" ");
      for (const [pattern, allergen] of [[/sesame|tahini/i, "sesame"], [/soy|tofu|tempeh/i, "soy"], [/yogurt|cheese|whey|skim milk/i, "dairy"]] as const) {
        if (pattern.test(ingredients)) expect(recipe.allergens, recipe.id).toContain(allergen);
      }
      if (recipe.tags.includes("seeded")) expect(recipeNutritionSource(recipe)).toBe("generated_recipe_estimate");
    }
    expect(applyRecipeFilters(RECIPES, [], ["nuts"]).some(recipe => recipe.allergens.includes("peanut"))).toBe(false);
    expect(applyRecipeFilters(RECIPES, [], ["eggs"]).some(recipe => recipe.allergens.includes("egg"))).toBe(false);
  });

  it("supports useful autocomplete and closest-match search across domains", () => {
    expect(searchFoods("chikn", 5).map((food) => food.name).join(" ")).toMatch(/Chicken/i);
    expect(searchFoods("greek yog", 5)[0].name).toMatch(/Greek yogurt/i);

    expect(searchRecipes("chiken bowl").map((recipe) => recipe.title).join(" ")).toMatch(/Chicken/i);
    expect(searchRecipes("post workout smoothie").map((recipe) => recipe.title).join(" ")).toMatch(/smoothie/i);

    expect(searchWorkouts("mobility reset").map((workout) => workout.title).join(" ")).toMatch(/Mobility/i);
    expect(searchWorkouts("uppper pull").map((workout) => workout.title).join(" ")).toMatch(/Upper pull/i);
  });
});

describe("coach action verifier", () => {
  it("can create/update meal, grocery, workout, and plan state through safe tools", async () => {
    const { ctx } = makeCtx();

    const meal = (await getTool("log_custom_meal")!.run(
      { name: "Verifier dinner", kcal: 510, protein: 38, carbs: 52, fat: 14, meal_slot: "dinner" },
      ctx,
    )) as ToolRunResult;
    expect(meal.persisted).toBe(true);
    expect(meal.mutations?.[0]?.kind).toBe("add_meal");

    const grocery = (await getTool("add_grocery_item")!.run(
      { name: "Bananas" },
      ctx,
    )) as ToolRunResult;
    expect(grocery.persisted).toBe(true);
    expect(grocery.mutations?.[0]?.kind).toBe("set_grocery");

    const workout = (await getTool("log_workout")!.run(
      { name: "Verifier walk", duration_min: 25, category: "cardio", calories: 120 },
      ctx,
    )) as ToolRunResult;
    expect(workout.persisted).toBe(true);
    expect(workout.mutations?.[0]?.kind).toBe("add_workout");

    const plan = (await getTool("update_goal_plan")!.run(
      { primary_goal: "perform", target_calories: 2400, target_protein: 180 },
      ctx,
    )) as ToolRunResult;
    expect(plan.persisted).toBe(true);
    expect(plan.mutations?.[0]?.kind).toBe("set_goal_plan");
  });
});
