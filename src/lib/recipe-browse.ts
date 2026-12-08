import type { MealType } from "@/lib/fuelwell-data";
import { nextOpenMeal } from "@/lib/next-open-meal";
import { normalizeSearchText } from "@/lib/search-utils";
import { recipeMatchesDiet, type Recipe, type RecipeIngredient } from "@/lib/recipes-data";
import { DIET_FILTERS, type DietFilter } from "@/lib/use-preferences";

export type RecipeMeal = Recipe["meal"];
export const RECIPE_MEALS: readonly RecipeMeal[] = ["Breakfast", "Lunch", "Dinner", "Snack"];

export type MacrosLeft = { calories: number; protein: number; carbs: number; fat: number };

export type CollectionId = "grocery" | "no-cook" | "post-workout" | "batch";

export type RecipeFacets = {
  meal: RecipeMeal | null;
  maxMinutes: number | null;
  minProtein: number | null;
  maxCalories: number | null;
  fitsToday: boolean;
  collection: CollectionId | null;
};

export const EMPTY_FACETS: RecipeFacets = {
  meal: null,
  maxMinutes: null,
  minProtein: null,
  maxCalories: null,
  fitsToday: false,
  collection: null,
};

/** Diets live in the saved profile, not in the page's facet state. */
export type BrowseContext = {
  diets: readonly DietFilter[];
  left: MacrosLeft;
  groceryNames: readonly string[];
};

export const TIME_CHOICES = [15, 20, 30] as const;
export const PROTEIN_CHOICES = [20, 30, 35, 40] as const;
export const CALORIE_CHOICES = [400, 500, 600] as const;

export const TIME_BINS = [
  { label: "0–14", min: 0, max: 14 },
  { label: "15–19", min: 15, max: 19 },
  { label: "20–24", min: 20, max: 24 },
  { label: "25–29", min: 25, max: 29 },
  { label: "30–34", min: 30, max: 34 },
  { label: "35+ min", min: 35, max: Number.POSITIVE_INFINITY },
] as const;

export const COLLECTION_LABEL: Record<CollectionId, string> = {
  grocery: "From your grocery list",
  "no-cook": "No cook",
  "post-workout": "After a workout",
  batch: "Batch for the week",
};

const COLLECTION_TAGS: Record<Exclude<CollectionId, "grocery">, string[]> = {
  "no-cook": ["no cook"],
  "post-workout": ["post-workout"],
  batch: ["batch", "meal prep"],
};

/* ----------------------------------------------------------------- fit -- */

export type RecipeFit = {
  fits: boolean;
  /** Macros one serving takes past what is left. Protein is a floor to reach, so it never counts. */
  over: Array<"calories" | "carbs" | "fat">;
  kcalShare: number;
  proteinShare: number;
  kcalOver: number;
};

const share = (value: number, left: number) => (left > 0 ? value / left : value > 0 ? Number.POSITIVE_INFINITY : 0);

export function recipeFit(recipe: Recipe, left: MacrosLeft): RecipeFit {
  const n = recipe.perServing;
  const over: RecipeFit["over"] = [];
  if (n.calories > left.calories) over.push("calories");
  if (n.carbs > left.carbs) over.push("carbs");
  if (n.fat > left.fat) over.push("fat");
  return {
    fits: over.length === 0,
    over,
    kcalShare: share(n.calories, left.calories),
    proteinShare: share(n.protein, left.protein),
    kcalOver: Math.max(0, n.calories - left.calories),
  };
}

/* ------------------------------------------------------------- grocery -- */

const INGREDIENT_NOISE = new Set([
  "cooked", "fresh", "diced", "sliced", "minced", "chopped", "crumbled", "drained", "halved", "mashed",
  "peeled", "spiralized", "dry", "plain", "low", "fat", "and", "or", "the", "with", "of", "for", "extra",
  "firm", "large", "small", "medium", "mixed", "baby", "whole", "lean", "seasoned", "roasted", "grilled",
  "baked", "sauteed", "light", "unsweetened", "florets", "fillet", "fillets", "breast", "steak",
]);

function singular(word: string) {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith("oes")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Whole-word tokens, so "ice" never matches inside "rice". */
export function ingredientTokens(name: string) {
  const head = name.split(",")[0];
  return normalizeSearchText(head)
    .split(/\s+/)
    .map(singular)
    .filter((word) => word.length >= 3 && !INGREDIENT_NOISE.has(word));
}

/** The whole name with case, punctuation and plurals evened out; prep notes after a comma are dropped. */
export function groceryKey(name: string) {
  return normalizeSearchText(name.split(",")[0])
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
    .join(" ");
}

/** Same item only when the whole names agree: "Butter" is not "Peanut butter". */
export function matchesGroceryItem(ingredient: string, grocery: string) {
  const key = groceryKey(ingredient);
  return key.length > 0 && key === groceryKey(grocery);
}

export function onGroceryList(ingredient: string, groceryNames: readonly string[]) {
  return groceryNames.some((name) => matchesGroceryItem(ingredient, name));
}

/** A recipe counts as "from your list" when two or more of its ingredients are on it. */
export function recipeFromGroceryList(recipe: Recipe, groceryNames: readonly string[]) {
  if (groceryNames.length === 0) return false;
  return recipe.ingredients.filter((ingredient) => onGroceryList(ingredient.item, groceryNames)).length >= 2;
}

/* ------------------------------------------------------------- filters -- */

function inCollection(recipe: Recipe, collection: CollectionId, ctx: BrowseContext) {
  if (collection === "grocery") return recipeFromGroceryList(recipe, ctx.groceryNames);
  return recipe.tags.some((tag) => COLLECTION_TAGS[collection].includes(tag));
}

export function matchesFacets(recipe: Recipe, facets: RecipeFacets, ctx: BrowseContext) {
  if (facets.meal && recipe.meal !== facets.meal) return false;
  if (facets.maxMinutes !== null && recipe.minutes > facets.maxMinutes) return false;
  if (facets.minProtein !== null && recipe.perServing.protein < facets.minProtein) return false;
  if (facets.maxCalories !== null && recipe.perServing.calories > facets.maxCalories) return false;
  if (!ctx.diets.every((diet) => recipeMatchesDiet(recipe, diet))) return false;
  if (facets.fitsToday && !recipeFit(recipe, ctx.left).fits) return false;
  if (facets.collection && !inCollection(recipe, facets.collection, ctx)) return false;
  return true;
}

export function filterRecipes(pool: readonly Recipe[], facets: RecipeFacets, ctx: BrowseContext) {
  return pool.filter((recipe) => matchesFacets(recipe, facets, ctx));
}

export function countWith(
  pool: readonly Recipe[],
  facets: RecipeFacets,
  ctx: BrowseContext,
  patch: Partial<RecipeFacets>,
  diets: readonly DietFilter[] = ctx.diets,
) {
  const next = { ...facets, ...patch };
  const nextCtx = { ...ctx, diets };
  let count = 0;
  for (const recipe of pool) if (matchesFacets(recipe, next, nextCtx)) count += 1;
  return count;
}

export function activeFacetCount(facets: RecipeFacets) {
  return [
    facets.meal,
    facets.maxMinutes,
    facets.minProtein,
    facets.maxCalories,
    facets.fitsToday || null,
    facets.collection,
  ].filter((value) => value !== null).length;
}

/** Bar heights for the time histogram: how many recipes fall in each bin. */
export function timeHistogram(recipes: readonly Recipe[]) {
  return TIME_BINS.map((bin) => ({
    ...bin,
    count: recipes.filter((recipe) => recipe.minutes >= bin.min && recipe.minutes <= bin.max).length,
  }));
}

/* ------------------------------------------------------------- scoring -- */

const MEAL_TO_SLOT: Record<RecipeMeal, MealType> = {
  Breakfast: "breakfast",
  Lunch: "lunch",
  Dinner: "dinner",
  Snack: "snack",
};
export const mealTypeOf = (meal: RecipeMeal) => MEAL_TO_SLOT[meal];
export const recipeMealOf = (slot: MealType): RecipeMeal =>
  (slot.charAt(0).toUpperCase() + slot.slice(1)) as RecipeMeal;

/** Share of a day's energy each slot usually takes. */
const SLOT_WEIGHT: Record<MealType, number> = { breakfast: 0.25, lunch: 0.32, dinner: 0.33, snack: 0.1 };
const SLOT_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

/**
 * The part of what is left that this slot should use, given the slots still
 * open after it. Dinner with only a snack to go gets most of what is left.
 */
export function slotShare(slot: MealType, loggedTypes: Iterable<MealType>) {
  const logged = new Set(loggedTypes);
  const index = SLOT_ORDER.indexOf(slot);
  const open = SLOT_ORDER.filter((candidate, i) => candidate === slot || (i > index && !logged.has(candidate)));
  const total = open.reduce((sum, candidate) => sum + SLOT_WEIGHT[candidate], 0);
  return total > 0 ? SLOT_WEIGHT[slot] / total : 1;
}

export type ScoreContext = {
  left: MacrosLeft;
  loggedTypes: readonly MealType[];
  likes?: readonly string[];
  now?: Date;
};

/**
 * 0 to about 1.1. Closeness of the serving's kcal to this slot's share of
 * what is left, plus how much of that share's protein it covers. A serving
 * that goes over what is left scores 0.
 */
export function scoreRecipe(recipe: Recipe, ctx: ScoreContext, slot: MealType = mealTypeOf(recipe.meal)) {
  if (!recipeFit(recipe, ctx.left).fits) return 0;
  const portion = slotShare(slot, ctx.loggedTypes);
  const idealKcal = Math.max(ctx.left.calories * portion, 1);
  const idealProtein = Math.max(ctx.left.protein * portion, 1);
  const kcalCloseness = Math.max(0, 1 - Math.abs(recipe.perServing.calories - idealKcal) / idealKcal);
  const proteinCover = Math.min(recipe.perServing.protein / idealProtein, 1.2);
  const liked = ctx.likes?.includes(recipe.id) ? 0.1 : 0;
  return 0.5 * kcalCloseness + 0.4 * proteinCover + liked + 0.0001;
}

export type BestFit = {
  recipe: Recipe;
  slot: MealType;
  kcalLeftAfter: number;
  proteinShare: number;
};

/**
 * The best recipe for the next open meal: same meal slot, fits what is left,
 * not already logged today or in this week's plan, not disliked.
 */
export function bestFitForNextMeal(
  pool: readonly Recipe[],
  ctx: ScoreContext & { skipTitles: ReadonlySet<string>; dislikes?: readonly string[]; now: Date },
): BestFit | null {
  const slot = nextOpenMeal(ctx.loggedTypes, ctx.now);
  const meal = recipeMealOf(slot);
  let best: { recipe: Recipe; score: number } | null = null;
  for (const recipe of pool) {
    if (recipe.meal !== meal) continue;
    if (ctx.skipTitles.has(recipe.title.toLowerCase())) continue;
    if (ctx.dislikes?.includes(recipe.id)) continue;
    const score = scoreRecipe(recipe, ctx, slot);
    if (score <= 0) continue;
    if (!best || score > best.score) best = { recipe, score };
  }
  if (!best) return null;
  return {
    recipe: best.recipe,
    slot,
    kcalLeftAfter: ctx.left.calories - best.recipe.perServing.calories,
    proteinShare: share(best.recipe.perServing.protein, ctx.left.protein),
  };
}

export type RecipeSort = "best" | "quick" | "protein" | "kcal";
export const RECIPE_SORTS: readonly { value: RecipeSort; label: string }[] = [
  { value: "best", label: "Best fit first" },
  { value: "quick", label: "Quickest first" },
  { value: "protein", label: "Most protein first" },
  { value: "kcal", label: "Fewest kcal first" },
];

/** Stable: ties keep the incoming order (search rank, then likes). */
/** Recipes for another meal than the next open one rank below it unless they fit far better. */
const OFF_SLOT_WEIGHT = 0.6;

export function sortRecipes(list: readonly Recipe[], sort: RecipeSort, ctx: ScoreContext) {
  const slot = nextOpenMeal(ctx.loggedTypes, ctx.now ?? new Date());
  const key = (recipe: Recipe) => {
    switch (sort) {
      case "quick":
        return recipe.minutes;
      case "protein":
        return -recipe.perServing.protein;
      case "kcal":
        return recipe.perServing.calories;
      default: {
        const score = scoreRecipe(recipe, ctx, slot) * (mealTypeOf(recipe.meal) === slot ? 1 : OFF_SLOT_WEIGHT);
        return score > 0 ? -score : recipeFit(recipe, ctx.left).kcalOver;
      }
    }
  };
  return list
    .map((recipe, index) => ({ recipe, index, key: key(recipe) }))
    .sort((a, b) => a.key - b.key || a.index - b.index)
    .map((row) => row.recipe);
}

/* --------------------------------------------------------- empty state -- */

export type FacetFix = { id: string; label: string; count: number; patch: Partial<RecipeFacets>; diets?: DietFilter[]; clearQuery?: boolean };

const dietLabel = (diet: DietFilter) => DIET_FILTERS.find((filter) => filter.id === diet)?.label ?? diet;

/** "No low carb dinner under 30 min has 35g of protein." */
export function describeClash(facets: RecipeFacets, diets: readonly DietFilter[], query: string) {
  const words = diets.filter((diet) => diet !== "high-protein").map((diet) => dietLabel(diet).toLowerCase());
  if (facets.collection) words.push(COLLECTION_LABEL[facets.collection].toLowerCase());
  const noun = facets.meal ? facets.meal.toLowerCase() : "recipe";
  const subject = `No ${[...words, noun].join(" ")}`;
  const term = query.trim();
  const parts: string[] = [];
  if (facets.maxMinutes !== null) parts.push(`ready in ${facets.maxMinutes} min`);
  if (facets.maxCalories !== null) parts.push(`at ${facets.maxCalories} kcal or less`);
  if (facets.fitsToday) parts.push("that fits what's left");
  const protein = facets.minProtein ?? (diets.includes("high-protein") ? 30 : null);
  if (protein !== null) parts.push(`has ${protein}g of protein`);
  if (parts.length === 0) return term ? `${subject} matches "${term}".` : `${subject} matches these filters.`;
  return `${[subject, ...(term ? [`matching "${term}"`] : []), ...parts].join(" ")}.`;
}

/**
 * One-change fixes for an empty result: each loosens a single filter and
 * reports how many recipes it would bring back. Best three, most results first.
 */
export function emptyStateFixes(
  pool: readonly Recipe[],
  searchPool: readonly Recipe[],
  facets: RecipeFacets,
  ctx: BrowseContext,
  query: string,
): FacetFix[] {
  const fixes: FacetFix[] = [];
  for (const diet of ctx.diets) {
    const diets = ctx.diets.filter((d) => d !== diet);
    fixes.push({ id: `diet-${diet}`, label: `Remove ${dietLabel(diet)}`, count: countWith(searchPool, facets, ctx, {}, diets), patch: {}, diets });
  }
  if (facets.meal) {
    const options = RECIPE_MEALS.filter((meal) => meal !== facets.meal)
      .map((meal) => ({ meal, count: countWith(searchPool, facets, ctx, { meal }) }))
      .sort((a, b) => b.count - a.count);
    const top = options[0];
    if (top) fixes.push({ id: "meal", label: `Switch to ${top.meal.toLowerCase()}`, count: top.count, patch: { meal: top.meal } });
  }
  if (facets.minProtein !== null) {
    const lower = [...PROTEIN_CHOICES].reverse().find((grams) => grams < facets.minProtein!);
    const patch = { minProtein: lower ?? null };
    fixes.push({ id: "protein", label: lower ? `Lower protein to ${lower}g` : "Any protein", count: countWith(searchPool, facets, ctx, patch), patch });
  }
  if (facets.maxMinutes !== null) {
    const higher = TIME_CHOICES.find((minutes) => minutes > facets.maxMinutes!);
    const patch = { maxMinutes: higher ?? null };
    fixes.push({ id: "time", label: higher ? `Allow up to ${higher} min` : "Any time", count: countWith(searchPool, facets, ctx, patch), patch });
  }
  if (facets.maxCalories !== null) {
    const higher = CALORIE_CHOICES.find((kcal) => kcal > facets.maxCalories!);
    const patch = { maxCalories: higher ?? null };
    fixes.push({ id: "kcal", label: higher ? `Allow up to ${higher} kcal` : "Any calories", count: countWith(searchPool, facets, ctx, patch), patch });
  }
  if (facets.fitsToday) {
    fixes.push({ id: "fits", label: "Turn off Fits today", count: countWith(searchPool, facets, ctx, { fitsToday: false }), patch: { fitsToday: false } });
  }
  if (facets.collection) {
    fixes.push({ id: "collection", label: `Remove ${COLLECTION_LABEL[facets.collection]}`, count: countWith(searchPool, facets, ctx, { collection: null }), patch: { collection: null } });
  }
  if (query.trim()) {
    fixes.push({ id: "query", label: "Clear the search", count: countWith(pool, facets, ctx, {}), patch: {}, clearQuery: true });
  }
  return fixes
    .filter((fix) => fix.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
}

/* ------------------------------------------------------------- amounts -- */

/** Curated recipes list the whole batch; seeded ones list one serving. */
export function ingredientBaseServings(recipe: Recipe) {
  return recipe.tags.includes("seeded") ? 1 : recipe.servings;
}

const FRACTIONS: Array<[number, string]> = [
  [0.25, "1/4"], [1 / 3, "1/3"], [0.5, "1/2"], [2 / 3, "2/3"], [0.75, "3/4"],
];

function parseQuantity(text: string): number | null {
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const decimal = Number(text);
  return Number.isFinite(decimal) ? decimal : null;
}

function formatQuantity(value: number, fractional: boolean) {
  if (Math.abs(value - Math.round(value)) < 0.01) return String(Math.round(value));
  if (fractional) {
    const whole = Math.floor(value);
    const rest = value - whole;
    const near = FRACTIONS.find(([fraction]) => Math.abs(fraction - rest) < 0.06);
    if (near) return whole > 0 ? `${whole} ${near[1]}` : near[1];
  }
  if (value >= 20) return String(Math.round(value));
  return String(Math.round(value * 10) / 10);
}

const MASS_UNITS = /^(g|kg|ml|l|oz|lb)\b/i;

/**
 * Scales a free-text amount: "2 x 150 g" scales the count, "260 g" the
 * grams, "1/2" stays a fraction. Amounts without a leading number
 * ("to taste") are left alone.
 */
export function scaleAmount(amount: string, factor: number) {
  if (factor === 1) return amount;
  const trimmed = amount.trim();
  const times = trimmed.match(/^(\d+(?:\.\d+)?)\s*x\s*(.+)$/i);
  if (times) return `${formatQuantity(Number(times[1]) * factor, true)} x ${times[2]}`;
  const lead = trimmed.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(\s*)(.*)$/);
  if (!lead) return amount;
  const quantity = parseQuantity(lead[1]);
  if (quantity === null) return amount;
  const scaled = quantity * factor;
  const rest = quantity === 1 && scaled !== 1 && /^(serving|scoop|slice|cup|egg|clove)$/i.test(lead[3]) ? `${lead[3]}s` : lead[3];
  const fractional = !MASS_UNITS.test(rest);
  return `${formatQuantity(scaled, fractional)}${lead[2]}${rest}`;
}

export function scaledIngredients(recipe: Recipe, servings: number): RecipeIngredient[] {
  const factor = servings / ingredientBaseServings(recipe);
  return recipe.ingredients.map((ingredient) => ({ ...ingredient, amount: scaleAmount(ingredient.amount, factor) }));
}

/* --------------------------------------------------------------- steps -- */

/** First "12 minutes" / "5 min" in a step, as minutes. */
export function parseStepMinutes(step: string): number | null {
  const match = step.match(/(\d+(?:\.\d+)?)\s*(?:-|to)?\s*(?:\d+\s*)?(?:minutes?|mins?)\b/i);
  if (!match) return null;
  const minutes = Number(match[1]);
  return minutes > 0 && minutes <= 240 ? minutes : null;
}

/** Ingredients a step names by any of their key words. */
export function ingredientsForStep(step: string, ingredients: readonly RecipeIngredient[]) {
  const words = new Set(normalizeSearchText(step).split(/\s+/).map(singular));
  return ingredients.filter((ingredient) => ingredientTokens(ingredient.item).some((token) => words.has(token)));
}

/* --------------------------------------------------------------- yours -- */

export function titleKey(title: string) {
  return title.trim().toLowerCase();
}
