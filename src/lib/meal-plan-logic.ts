import { groceryKey, onGroceryList } from "@/lib/recipe-browse";
import { RECIPES, type Recipe } from "@/lib/recipes-data";
import {
  inferGroceryCategory,
  inferGroceryDetails,
  type GroceryCategory,
  type RichGroceryItem,
} from "@/lib/use-grocery-list";
import type { PlanDay, PlannedMeal, PlanSlot } from "@/lib/meal-plan-types";

export type PlanMacros = { calories: number; protein: number; carbs: number; fat: number };

const RECIPE_BY_ID = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));

export function recipeForPlannedMeal(meal: Pick<PlannedMeal, "recipeId">): Recipe | undefined {
  return meal.recipeId ? RECIPE_BY_ID.get(meal.recipeId) : undefined;
}

export const isPlanned = (meal: PlannedMeal) => meal.status !== "open";

/** Planned and logged meals only; an open slot is a suggestion, not part of the day (PLN-05). */
export function plannedMacros(meals: readonly PlannedMeal[], skipSlot?: PlanSlot): PlanMacros {
  return meals.reduce(
    (sum, meal) => {
      if (!isPlanned(meal) || meal.slot === skipSlot) return sum;
      const recipe = recipeForPlannedMeal(meal);
      return {
        calories: sum.calories + meal.calories,
        protein: sum.protein + meal.protein,
        carbs: sum.carbs + (recipe?.perServing.carbs ?? 0),
        fat: sum.fat + (recipe?.perServing.fat ?? 0),
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

const slotWord = (slot: PlanSlot) => slot.toLowerCase();

function joinWords(words: string[]) {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** One line on whether the planned day lands on target (PLN-05). */
export function dayVerdict(day: PlanDay, targets: PlanMacros): string {
  const totals = plannedMacros(day.meals);
  const open = day.meals.filter((meal) => !isPlanned(meal)).map((meal) => meal.slot);
  const openText = open.length === 0
    ? ""
    : ` ${joinWords(open.map((slot, index) => (index === 0 ? slot : slotWord(slot))))} ${open.length === 1 ? "is" : "are"} open.`;
  const gap = targets.calories - totals.calories;
  const tolerance = Math.max(50, targets.calories * 0.05);
  if (Math.abs(gap) <= tolerance) {
    const proteinShort = targets.protein - totals.protein;
    return proteinShort > 10
      ? `Lands on calories, ${Math.round(proteinShort)}g protein short.${openText}`
      : `Lands on target.${openText}`;
  }
  return gap > 0
    ? `${Math.round(gap).toLocaleString()} kcal short of target.${openText}`
    : `${Math.round(-gap).toLocaleString()} kcal over target.${openText}`;
}

/* -------------------------------------------------------------- calendar -- */

export type WeekSlot = { iso: string; label: string; date: string; day?: PlanDay };

function parseIso(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isoOf(date: Date) {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The seven days of the plan's week, each with its planned day when one exists. */
export function weekCalendar(weekStart: string, days: readonly PlanDay[]): WeekSlot[] {
  const monday = parseIso(weekStart);
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + offset);
    const iso = isoOf(date);
    return {
      iso,
      label: date.toLocaleDateString("en-US", { weekday: "short" }),
      date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      day: days.find((day) => day.iso === iso),
    };
  });
}

/** The next open slot today or later; a past day is never offered (lead decision A). */
export function nextOpenSlot(days: readonly PlanDay[], todayIso: string) {
  const sorted = [...days].filter((day) => day.iso >= todayIso).sort((a, b) => a.iso.localeCompare(b.iso));
  return sorted.flatMap((day) => day.meals.filter((meal) => !isPlanned(meal)).map((meal) => ({ day, meal })))[0];
}

/* ------------------------------------------------------------------ swap -- */

const VARIANT_WORDS = new Set(["classic", "speedy", "high-volume", "post-workout", "steady", "macro", "high", "volume", "post", "workout"]);

/**
 * Recipes generated as variants of one dish ("Chicken speedy stir-fry",
 * "Chicken post-workout stir-fry") share a key, so the swap sheet never offers
 * two near-identical cards.
 */
export function variantKey(recipe: Pick<Recipe, "title">) {
  return recipe.title
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => !VARIANT_WORDS.has(word))
    .join(" ");
}

export type SwapRank = "Best fit" | "Closest calories" | "Quicker";
export type SwapChoice = { rank: SwapRank; recipe: Recipe; note: string };

export type SwapOptions = {
  left: { calories: number; protein: number };
  dayProtein: number;
  choices: SwapChoice[];
};

/**
 * Three ranked replacements for one slot (PLN-02). What is left is the day's
 * target minus the other planned meals. Best fit covers the most protein
 * without going over the calories left; Closest calories stays nearest the
 * meal being replaced; Quicker covers the most protein among faster recipes.
 */
export function swapOptions(
  day: PlanDay,
  slot: PlanSlot,
  targets: PlanMacros,
  pool: readonly Recipe[] = RECIPES,
): SwapOptions {
  const current = day.meals.find((meal) => meal.slot === slot);
  const others = plannedMacros(day.meals, slot);
  const left = {
    calories: Math.max(0, targets.calories - others.calories),
    protein: Math.max(0, targets.protein - others.protein),
  };
  const dayProtein = plannedMacros(day.meals).protein;
  const onDay = new Set(day.meals.filter((meal) => meal.slot !== slot).map((meal) => meal.title.toLowerCase()));
  const currentRecipe = current ? recipeForPlannedMeal(current) : undefined;
  const taken = new Set<string>();
  if (currentRecipe) taken.add(variantKey(currentRecipe));
  const candidates = pool.filter(
    (recipe) => recipe.meal === slot && recipe.title.toLowerCase() !== current?.title.toLowerCase() && !onDay.has(recipe.title.toLowerCase()),
  );
  const proteinAfter = (recipe: Recipe) => others.protein + recipe.perServing.protein;
  const covered = (recipe: Recipe) => Math.min(recipe.perServing.protein, left.protein);
  const choices: SwapChoice[] = [];
  const take = (rank: SwapRank, ranked: Recipe[], note: (recipe: Recipe) => string) => {
    const pick = ranked.find((recipe) => !taken.has(variantKey(recipe)));
    if (!pick) return;
    taken.add(variantKey(pick));
    choices.push({ rank, recipe: pick, note: note(pick) });
  };

  const within = candidates.filter((recipe) => recipe.perServing.calories <= left.calories);
  const bestPool = within.length > 0 ? within : candidates;
  take(
    "Best fit",
    [...bestPool].sort(
      (a, b) => covered(b) - covered(a) || b.perServing.protein - a.perServing.protein || a.perServing.calories - b.perServing.calories,
    ),
    (recipe) => `Day protein ${dayProtein}g to ${proteinAfter(recipe)}g`,
  );

  const reference = current?.calories ?? left.calories;
  take(
    "Closest calories",
    [...candidates].sort(
      (a, b) =>
        Math.abs(a.perServing.calories - reference) - Math.abs(b.perServing.calories - reference) ||
        b.perServing.protein - a.perServing.protein,
    ),
    (recipe) => {
      const diff = recipe.perServing.calories - reference;
      const kcal = Math.abs(diff) <= Math.max(10, reference * 0.02)
        ? "Same calories"
        : `${Math.abs(diff).toLocaleString()} kcal ${diff > 0 ? "more" : "less"}`;
      return `${kcal}, protein to ${proteinAfter(recipe)}g`;
    },
  );

  const currentMinutes = currentRecipe?.minutes ?? Number.POSITIVE_INFINITY;
  const quicker = candidates.filter((recipe) => recipe.minutes < currentMinutes);
  take(
    "Quicker",
    [...(quicker.length > 0 ? quicker : candidates)].sort(
      (a, b) => covered(b) - covered(a) || a.minutes - b.minutes,
    ),
    (recipe) => `${recipe.minutes} min, protein to ${proteinAfter(recipe)}g`,
  );

  return { left, dayProtein, choices };
}

/* ------------------------------------------------------------- groceries -- */

export type PlanGroceryAddition = {
  key: string;
  name: string;
  amount: string;
  category: GroceryCategory;
  sources: string[];
};

export type PlanGroceries = {
  /** Planned meals from today on that are not logged and not open (lead decision B). */
  mealCount: number;
  additions: PlanGroceryAddition[];
  /** Distinct ingredients skipped because the list already has them. */
  alreadyOnList: number;
};

function displayName(item: string) {
  return item.split(",")[0].trim();
}

function combineAmounts(amounts: string[]) {
  const counts = new Map<string, number>();
  for (const amount of amounts) counts.set(amount, (counts.get(amount) ?? 0) + 1);
  return [...counts.entries()].map(([amount, count]) => (count > 1 ? `${count} x ${amount}` : amount)).join(" + ");
}

/**
 * The ingredients the planned meals still need (PLN-03, fault 5). Logged
 * meals are eaten and open slots are only suggestions, so both are left
 * out; ingredients already on the list are counted but not added again.
 */
export function planGroceries(days: readonly PlanDay[], groceryNames: readonly string[], fromIso = ""): PlanGroceries {
  const byKey = new Map<string, { name: string; amounts: string[]; sources: string[] }>();
  const skipped = new Set<string>();
  let mealCount = 0;
  for (const day of days) {
    if (day.iso < fromIso) continue;
    for (const meal of day.meals) {
      if (meal.status === "open" || meal.status === "logged") continue;
      const recipe = recipeForPlannedMeal(meal);
      if (!recipe) continue;
      mealCount += 1;
      for (const ingredient of recipe.ingredients) {
        const key = groceryKey(ingredient.item);
        if (!key) continue;
        if (onGroceryList(ingredient.item, groceryNames)) {
          skipped.add(key);
          continue;
        }
        const entry = byKey.get(key) ?? { name: displayName(ingredient.item), amounts: [], sources: [] };
        entry.amounts.push(ingredient.amount);
        if (!entry.sources.includes(recipe.title)) entry.sources.push(recipe.title);
        byKey.set(key, entry);
      }
    }
  }
  const additions = [...byKey.entries()].map(([key, entry]) => ({
    key,
    name: entry.name,
    amount: combineAmounts(entry.amounts),
    category: inferGroceryCategory(entry.name),
    sources: entry.sources,
  }));
  return { mealCount, additions, alreadyOnList: skipped.size };
}

/** Store-walk order, the same order the grocery list uses. */
export const GROCERY_SECTIONS: GroceryCategory[] = ["Protein", "Produce", "Dairy", "Pantry", "Frozen", "Other"];

/** Grocery rows for the chosen additions; `id` is a placeholder the store swaps for a UUID. */
export function groceryItemsFromPlan(additions: readonly PlanGroceryAddition[], stamp = Date.now()): RichGroceryItem[] {
  return additions.map((addition, index) => ({
    id: `plan-${stamp}-${index}`,
    name: addition.name,
    amount: addition.amount,
    category: addition.category,
    source: addition.sources[0] ?? "Meal plan",
    checked: false,
    ...inferGroceryDetails(addition.name, addition.amount, addition.category),
  }));
}

/** "12 added. 3 were already on your list." Used by every add-to-Groceries path. */
export function groceryAddMessage(added: number, already: number, noun: { one: string; other: string } = { one: "item", other: "items" }) {
  const addedText = added === 0
    ? "Nothing new to add."
    : `${added} ${added === 1 ? noun.one : noun.other} added to Groceries.`;
  if (already === 0) return addedText;
  return `${addedText} ${already} ${already === 1 ? "was" : "were"} already on your list.`;
}
