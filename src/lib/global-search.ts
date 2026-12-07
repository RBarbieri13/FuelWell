import { searchFoods } from "@/lib/food-database";
import { searchRecipes } from "@/lib/recipes-data";
import { rankedSearch } from "@/lib/search-utils";
import { searchWorkouts } from "@/lib/workout-library";

export type SearchGroup = "Pages" | "Foods" | "Recipes" | "Workouts";

export type SearchResult = {
  id: string;
  group: SearchGroup;
  label: string;
  detail?: string;
  href: string;
};

export const SEARCH_MIN_CHARS = 2;
export const SEARCH_GROUP_LIMIT = 4;

// App destinations by the names the rail and Quick log use, plus the words
// people search for them by.
export const SEARCH_PAGES: ReadonlyArray<{ label: string; href: string; keywords: string[] }> = [
  { label: "Today", href: "/app/dashboard", keywords: ["home", "dashboard"] },
  { label: "Daily review", href: "/app/daily-review", keywords: ["review", "history"] },
  { label: "Log meal", href: "/app/log", keywords: ["food", "log", "meal"] },
  { label: "Coach", href: "/app/coach", keywords: ["chat", "ask"] },
  { label: "Workouts", href: "/app/workouts", keywords: ["move", "exercise", "training"] },
  { label: "Recipes", href: "/app/recipes", keywords: ["cook"] },
  { label: "Meal plan", href: "/app/meal-plan", keywords: ["plan", "week"] },
  { label: "Groceries", href: "/app/grocery-list", keywords: ["grocery", "shopping"] },
  { label: "Recovery", href: "/app/recovery", keywords: ["sleep", "weight", "mood", "water"] },
  { label: "Progress", href: "/app/progress", keywords: ["trends", "fitness", "activity"] },
  { label: "Profile", href: "/app/profile", keywords: ["account", "goal"] },
  { label: "Settings", href: "/app/settings", keywords: ["privacy", "export", "preferences"] },
];

/**
 * One combined result list for the desktop top bar (SHL-11): app pages, then
 * the existing food, recipe and workout searches, capped per group. Foods
 * open the Log page with that food picked.
 */
export function searchEverything(query: string): SearchResult[] {
  if (query.trim().length < SEARCH_MIN_CHARS) return [];

  const pages = rankedSearch(SEARCH_PAGES, query, (page) => [page.label, ...page.keywords], SEARCH_GROUP_LIMIT).map(
    (page): SearchResult => ({ id: `page:${page.href}`, group: "Pages", label: page.label, href: page.href })
  );
  const foods = searchFoods(query, SEARCH_GROUP_LIMIT).map(
    (food): SearchResult => ({
      id: `food:${food.id}`,
      group: "Foods",
      label: food.name,
      detail: food.categoryLabel,
      href: `/app/log?mode=search&food=${encodeURIComponent(food.id)}`,
    })
  );
  const recipes = searchRecipes(query)
    .slice(0, SEARCH_GROUP_LIMIT)
    .map(
      (recipe): SearchResult => ({
        id: `recipe:${recipe.id}`,
        group: "Recipes",
        label: recipe.title,
        detail: recipe.meal,
        href: `/app/recipes?recipe=${encodeURIComponent(recipe.id)}`,
      })
    );
  const workouts = searchWorkouts(query, SEARCH_GROUP_LIMIT).map(
    (workout): SearchResult => ({
      id: `workout:${workout.id}`,
      group: "Workouts",
      label: workout.title,
      detail: workout.focus,
      href: `/app/workouts/${encodeURIComponent(workout.id)}`,
    })
  );

  return [...pages, ...foods, ...recipes, ...workouts];
}
