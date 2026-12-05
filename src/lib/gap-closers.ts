import { FOOD_DATABASE, macrosForPortion, type FoodItem as DatabaseFood } from "@/lib/food-database";
import {
  DEMO_FOODS,
  remaining,
  type MacroTotals,
  type MealItem,
  type MealType,
} from "@/lib/fuelwell-data";
import { applyRecipeFilters, RECIPES, type Recipe } from "@/lib/recipes-data";

export type GapCloser = {
  id: string;
  kind: "recipe" | "food";
  title: string;
  /** "Recipe · 34 min" or "Food · add to any meal". */
  detail: string;
  item: Omit<MealItem, "id">;
  /** What is left of the day after logging this one. */
  leaves: { calories: number; protein: number };
};

const PROTEIN_CATEGORIES = new Set(["poultry", "seafood", "eggs_dairy", "plant_protein", "beef_pork"]);

/**
 * Food rows carry no allergen field, so foods are screened by name. Each entry
 * lists the words that put a food in that allergy group.
 */
const ALLERGY_WORDS: Record<string, RegExp> = {
  shellfish: /shrimp|prawn|crab|lobster|scallop|clam|mussel|oyster|crayfish|langoustine/i,
  fish: /fish|salmon|tuna|cod|tilapia|trout|sardine|mackerel|halibut|anchov|haddock|pollock|bass|snapper/i,
  dairy: /milk|cheese|yogurt|yoghurt|whey|casein|cream|butter|kefir|ricotta|cottage|skyr|quark/i,
  milk: /milk|cheese|yogurt|yoghurt|whey|casein|cream|butter|kefir|ricotta|cottage|skyr|quark/i,
  egg: /egg/i,
  eggs: /egg/i,
  peanut: /peanut/i,
  peanuts: /peanut/i,
  "tree nuts": /almond|cashew|walnut|pecan|pistachio|hazelnut|macadamia|brazil nut/i,
  nuts: /almond|cashew|walnut|pecan|pistachio|hazelnut|macadamia|brazil nut|peanut/i,
  soy: /soy|tofu|tempeh|edamame/i,
  soybeans: /soy|tofu|tempeh|edamame/i,
  gluten: /wheat|seitan|bread|pasta|barley|rye/i,
  wheat: /wheat|seitan|bread|pasta|barley|rye/i,
  sesame: /sesame|tahini/i,
};

export function foodBlockedByAllergies(name: string, allergies: string[]) {
  return allergies.some((allergy) => ALLERGY_WORDS[allergy.trim().toLowerCase()]?.test(name) ?? false);
}

/** True when every allergy given is one the food screen can check. */
export function allergiesScreenable(allergies: string[]) {
  return allergies.every((allergy) => allergy.trim().toLowerCase() in ALLERGY_WORDS);
}

type Remaining = MacroTotals;

function leavesAfter(left: Remaining, item: Omit<MealItem, "id">) {
  return {
    calories: remaining(item.calories, left.calories),
    protein: remaining(item.protein, left.protein),
  };
}

/** Lower is better: distance from the protein aim, plus any carbs or fat past what is left. */
function fitCost(item: MacroTotals, left: Remaining, proteinAim: number) {
  return (
    Math.abs(item.protein - proteinAim) +
    Math.max(0, item.fat - left.fat) * 1.5 +
    Math.max(0, item.carbs - left.carbs) * 0.5
  );
}

function recipeSlot(slot: MealType): Recipe["meal"] {
  return slot === "breakfast" ? "Breakfast" : slot === "lunch" ? "Lunch" : slot === "dinner" ? "Dinner" : "Snack";
}

function recipeCandidates(slot: MealType, left: Remaining, proteinAim: number, allergies: string[]): GapCloser[] {
  return applyRecipeFilters(RECIPES, [], allergies)
    .filter((recipe) => recipe.meal === recipeSlot(slot))
    .filter((recipe) => recipe.perServing.calories > 0 && recipe.perServing.calories <= left.calories)
    .map((recipe) => {
      const { calories, protein, carbs, fat } = recipe.perServing;
      const item = {
        name: recipe.title,
        servings: 1,
        calories: Math.round(calories),
        protein: Math.round(protein),
        carbs: Math.round(carbs),
        fat: Math.round(fat),
        nutritionSource: "recipe_database" as const,
      };
      return {
        cost: fitCost(item, left, proteinAim),
        closer: {
          id: `recipe:${recipe.id}`,
          kind: "recipe" as const,
          title: recipe.title,
          detail: `Recipe · ${recipe.minutes} min`,
          item,
          leaves: leavesAfter(left, item),
        },
      };
    })
    .sort((a, b) => a.cost - b.cost || a.closer.title.localeCompare(b.closer.title))
    .map(({ closer }) => closer)
    .filter((closer, index, list) =>
      list.findIndex((other) => other.item.calories === closer.item.calories && other.item.protein === closer.item.protein) === index
    );
}

function databasePortion(food: DatabaseFood, left: Remaining, proteinAim: number) {
  const options = food.commonServings
    .map((serving) => ({ amount: serving.amount, macros: macrosForPortion(food, serving.amount) }))
    .filter(({ macros }) => macros.kcal > 0 && macros.kcal <= left.calories);
  options.sort((a, b) => Math.abs(a.macros.protein - proteinAim) - Math.abs(b.macros.protein - proteinAim));
  return options[0];
}

function foodCandidates(left: Remaining, proteinAim: number, allergies: string[]): GapCloser[] {
  const fromDatabase = FOOD_DATABASE.filter(
    (food) =>
      PROTEIN_CATEGORIES.has(food.category) &&
      food.tags.includes("high-protein") &&
      food.per100.protein <= 35 &&
      !foodBlockedByAllergies(food.name, allergies)
  ).flatMap((food) => {
    const portion = databasePortion(food, left, proteinAim);
    if (!portion) return [];
    const unit = food.servingUnit;
    const item = {
      name: `${food.name}, ${portion.amount} ${unit}`,
      servings: 1,
      calories: portion.macros.kcal,
      protein: portion.macros.protein,
      carbs: portion.macros.carbs,
      fat: portion.macros.fat,
      nutritionSource: "food_database" as const,
    };
    return [{ id: `food:${food.id}:${portion.amount}`, item }];
  });
  const fromDemo = DEMO_FOODS.filter(
    (food) =>
      food.tags.includes("high protein") &&
      food.calories <= left.calories &&
      !foodBlockedByAllergies(food.name, allergies)
  ).map((food) => ({
    id: `food:${food.id}`,
    item: {
      name: food.name,
      servings: 1,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      nutritionSource: "food_database" as const,
    },
  }));
  return [...fromDemo, ...fromDatabase]
    .map(({ id, item }) => ({
      cost: fitCost(item, left, proteinAim) + item.calories / 100,
      closer: {
        id,
        kind: "food" as const,
        title: item.name,
        detail: "Food · add to any meal",
        item,
        leaves: leavesAfter(left, item),
      },
    }))
    .sort((a, b) => a.cost - b.cost || a.closer.title.localeCompare(b.closer.title))
    .map(({ closer }) => closer);
}

/**
 * What to eat next to close the day's gap. A main meal gets the two recipes
 * for that slot that best fit the protein aim, then one high-protein food;
 * a snack gets foods only. Nothing past the calories left is offered.
 */
export function rankGapClosers({
  slot,
  left,
  proteinAim,
  allergies = [],
  limit = 3,
}: {
  slot: MealType;
  left: Remaining;
  proteinAim: number;
  allergies?: string[];
  limit?: number;
}): GapCloser[] {
  if (left.calories <= 0) return [];
  // A food rides alongside a meal, so it aims lower than a whole meal does.
  const foods = foodCandidates(left, Math.min(proteinAim, slot === "snack" ? 30 : 40), allergies);
  if (slot === "snack") return foods.slice(0, Math.min(limit, 2));
  const recipes = recipeCandidates(slot, left, proteinAim, allergies).slice(0, Math.max(0, limit - 1));
  return [...recipes, ...foods.slice(0, limit - recipes.length)];
}
