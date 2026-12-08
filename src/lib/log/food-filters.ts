import { filterFoods, type FoodItem } from "@/lib/food-database";
import type { DietFilter } from "@/lib/use-preferences";
import { portionTotals, standardServing } from "@/lib/log/meal-tray";

export type MineFilter = "all" | "favorites" | "dislikes" | "recent";
export type FoodSort = "best" | "protein" | "kcal";

export type FoodFilters = {
  diets: DietFilter[];
  /** Food database category key, or "" for every group. */
  group: string;
  mine: MineFilter;
  /** Generated preparation estimates (expanded_ingredients) are included unless switched off. */
  estimates: boolean;
};

const DIET_TO_FOOD_FILTER: Record<DietFilter, "high-protein" | "low-carb" | "low-fat" | "vegan-friendly"> = {
  "high-protein": "high-protein",
  "low-carb": "low-carb",
  "low-fat": "low-fat",
  vegan: "vegan-friendly",
};

/** Applies the Log facets in a fixed order, then the sort. "best" keeps the search ranking. */
export function filterFoodList(
  foods: FoodItem[],
  filters: FoodFilters,
  mine: { likes: string[]; dislikes: string[]; recent: string[] },
  sort: FoodSort,
): FoodItem[] {
  let items = foods;
  for (const diet of filters.diets) items = filterFoods(DIET_TO_FOOD_FILTER[diet], items);
  if (filters.group) items = items.filter((food) => food.category === filters.group);
  if (!filters.estimates) items = items.filter((food) => food.category !== "expanded_ingredients");
  if (filters.mine === "favorites") items = items.filter((food) => mine.likes.includes(food.id));
  if (filters.mine === "dislikes") items = items.filter((food) => mine.dislikes.includes(food.id));
  if (filters.mine === "recent") items = items.filter((food) => mine.recent.includes(food.id));
  if (sort === "best") return items;
  const serving = (food: FoodItem) => portionTotals(food, standardServing(food).amount);
  return [...items].sort((a, b) =>
    sort === "protein" ? serving(b).protein - serving(a).protein : serving(a).calories - serving(b).calories,
  );
}
