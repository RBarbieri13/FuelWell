"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

const RECIPE_BATCH_SIZE = 12;
import { ArrowRight, CalendarDays, Check, CheckCircle2, ChevronDown, Search, Sparkles } from "lucide-react";
import { Tag } from "@/components/ui/badge";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { StatTile } from "@/components/ui/stat-tile";
import { cn } from "@/lib/utils/cn";
import { RecipeCard, type RecipePlanStatus } from "@/components/recipes/recipe-card";
import { RecipeDetail } from "@/components/recipes/recipe-detail";
import {
  RECIPES,
  searchRecipes,
  applyRecipeFilters,
  type Recipe,
} from "@/lib/recipes-data";
import { usePreferences, rankByPreference, DIET_FILTERS } from "@/lib/use-preferences";
import { useDayLog } from "@/lib/use-day-log";
import { useMealPlan } from "@/lib/use-meal-plan";
import { remaining, sumMeals } from "@/lib/fuelwell-data";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";

export default function RecipesPage() {
  const [query, setQuery] = useState("");
  const [mealFilter, setMealFilter] = useState<"All" | Recipe["meal"]>("All");
  const [openRecipe, setOpenRecipe] = useState<Recipe | null>(null);
  const { diets, allergies, likes, dislikes, toggleDiet } = usePreferences();
  const { meals, targets } = useDayLog();
  const { days } = useMealPlan();

  // Deep-link support: /app/recipes?recipe=<id> opens that recipe's detail,
  // so other surfaces (grocery rows, plan slots) can link to a recipe.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("recipe");
    if (!requested) return;
    const match = RECIPES.find((candidate) => candidate.id === requested);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time URL read on mount, same pattern as signup/page.tsx
    if (match) setOpenRecipe(match);
  }, []);

  function openRecipeDialog(recipe: Recipe) {
    setOpenRecipe(recipe);
    window.history.replaceState(null, "", `/app/recipes?recipe=${recipe.id}`);
  }

  function closeRecipeDialog() {
    setOpenRecipe(null);
    window.history.replaceState(null, "", "/app/recipes");
  }

  // "Already planned / logged today" signals for recipe cards (audit R5).
  const planStatusByTitle = useMemo(() => {
    const map = new Map<string, RecipePlanStatus>();
    for (const day of days) {
      for (const meal of day.meals) {
        if (meal.status === "open") continue;
        const key = meal.title.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { label: `In plan · ${day.label}`, href: "/app/meal-plan" });
        }
      }
    }
    return map;
  }, [days]);
  const loggedTitles = useMemo(() => {
    const names = new Set<string>();
    for (const meal of meals) {
      names.add(meal.name.toLowerCase());
      meal.items.forEach((item) => names.add(item.name.toLowerCase()));
    }
    return names;
  }, [meals]);

  function planStatusFor(recipe: Recipe): RecipePlanStatus | null {
    const key = recipe.title.toLowerCase();
    if (loggedTitles.has(key)) return { label: "Logged today", href: "/app/nutrition" };
    return planStatusByTitle.get(key) ?? null;
  }
  const previewOverride = usePreviewOnboardingOverride();
  const todayTotals = sumMeals(meals);
  const effectiveTargets = {
    calories: Number(previewOverride?.macros?.calories) || targets.calories,
    protein: Number(previewOverride?.macros?.protein) || targets.protein,
    carbs: Number(previewOverride?.macros?.carbs) || targets.carbs,
    fat: Number(previewOverride?.macros?.fat) || targets.fat,
  };
  const leftToday = {
    calories: remaining(todayTotals.calories, effectiveTargets.calories),
    protein: remaining(todayTotals.protein, effectiveTargets.protein),
    carbs: remaining(todayTotals.carbs, effectiveTargets.carbs),
    fat: remaining(todayTotals.fat, effectiveTargets.fat),
  };

  const results = useMemo(() => {
    const searched = searchRecipes(query);
    const filtered = applyRecipeFilters(searched, diets, allergies);
    const byMeal =
      mealFilter === "All"
        ? filtered
        : filtered.filter((recipe) => recipe.meal === mealFilter);
    return rankByPreference(byMeal, (r) => r.id, { likes, dislikes });
  }, [query, mealFilter, diets, allergies, likes, dislikes]);

  // Batch the grid: rendering all 600+ tall cards at once makes the phone
  // page hundreds of thousands of pixels long. The batch size resets whenever
  // the filter key changes (render-time comparison, no effect needed).
  const filterKey = JSON.stringify([query, mealFilter, diets, allergies]);
  const [batch, setBatch] = useState({ key: filterKey, count: RECIPE_BATCH_SIZE });
  const visibleCount = batch.key === filterKey ? batch.count : RECIPE_BATCH_SIZE;
  const showMore = () =>
    setBatch({ key: filterKey, count: visibleCount + RECIPE_BATCH_SIZE });
  const visibleResults = results.slice(0, visibleCount);

  // Counts for the segmented control, taken before the meal filter is applied
  // so each tab can honestly say how many recipes it would show.
  const mealCounts = useMemo(() => {
    const pool = applyRecipeFilters(searchRecipes(query), diets, allergies);
    const counts: Record<string, number> = { All: pool.length };
    for (const recipe of pool) {
      counts[recipe.meal] = (counts[recipe.meal] ?? 0) + 1;
    }
    return counts;
  }, [query, diets, allergies]);

  const mealFilters: Array<"All" | Recipe["meal"]> = [
    "All",
    "Breakfast",
    "Lunch",
    "Dinner",
    "Snack",
  ];
  const quickCount = results.filter((recipe) => recipe.minutes <= 15).length;
  const highProteinCount = results.filter((recipe) => recipe.perServing.protein >= 30).length;
  const featured = results[0];
  const hasRecipeFilters = query.trim().length > 0 || mealFilter !== "All" || diets.length > 0;

  const remainingTags = [
    { label: "kcal", raw: leftToday.calories, value: leftToday.calories.toLocaleString(), variant: "default" as const },
    { label: "protein", raw: leftToday.protein, value: `${leftToday.protein}g`, variant: "info" as const },
    { label: "carbs", raw: leftToday.carbs, value: `${leftToday.carbs}g`, variant: "warning" as const },
    { label: "fat", raw: leftToday.fat, value: `${leftToday.fat}g`, variant: "error" as const },
  ];

  return (
    <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
      <header>
        <div className="flex items-center justify-between gap-3">
          <h1 className="type-display min-w-0 text-ink">Recipes</h1>
          <Link
            href="/app/meal-plan"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm, "shrink-0 px-3.5")}
          >
            <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
            Open meal plan
            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
          </Link>
        </div>
        <p className="mt-2 type-verdict text-primary-700">Find food that fits today.</p>
        <p className="mt-1 max-w-2xl text-sm leading-normal text-ink-muted">
          Search meals, filter to your diet, and open a recipe for full
          ingredients, prep steps, and per-serving nutrition.
        </p>
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:gap-x-10 lg:gap-y-5">
        <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
          <div>
            <p className="type-eyebrow text-primary-700">Left today</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {remainingTags.map((chip) => {
                // Nothing left is a different state from "still room" — it
                // should not render as just another neutral number.
                const met = chip.raw <= 0;
                return (
                  <Tag key={chip.label} size="lg" variant={chip.variant} className="whitespace-nowrap">
                    {met && (
                      <CheckCircle2 className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    )}
                    <span>
                      {chip.value} <span className="font-semibold">{chip.label}</span>
                    </span>
                  </Tag>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-ink-muted"
              strokeWidth={2}
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search recipes"
              aria-label="Search recipes"
              className="h-[46px] w-full rounded-full bg-surface pl-11 pr-4 text-base text-ink ring-1 ring-inset ring-hairline-strong transition placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500"
            />
          </div>

          <div className="relative min-w-0">
            <label className="block sm:hidden">
              <span className="sr-only">Recipe meal type</span>
              <select
                value={mealFilter}
                onChange={(event) => setMealFilter(event.currentTarget.value as "All" | Recipe["meal"])}
                aria-label="Recipe meal type"
                className="h-11 w-full appearance-none rounded-full bg-surface px-4 pr-10 text-base font-semibold text-ink ring-1 ring-inset ring-hairline-strong focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500"
              >
                {mealFilters.map((meal) => (
                  <option key={meal} value={meal}>
                    {meal} ({mealCounts[meal] ?? 0})
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-primary-700"
                strokeWidth={2.4}
              />
            </label>
            <div className="no-scrollbar -mx-4 hidden gap-2 overflow-x-auto px-4 py-1 sm:flex md:-mx-9 md:px-9 lg:mx-0 lg:flex-wrap lg:px-0">
              {mealFilters.map((meal) => {
                const count = mealCounts[meal] ?? 0;
                const active = mealFilter === meal;
                return (
                  <Chip
                    key={meal}
                    kind="filter"
                    selected={active}
                    onClick={() => setMealFilter(meal)}
                    className={cn(!active && count === 0 && "text-ink-muted")}
                  >
                    {meal}
                    <span className={cn("text-xs font-semibold", active ? "text-white/80" : "text-ink-muted")}>
                      {count}
                    </span>
                  </Chip>
                );
              })}
            </div>
          </div>

          <div>
            <p className="type-eyebrow text-primary-700">Diet filters</p>
            <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1 md:-mx-9 md:px-9 lg:mx-0 lg:flex-wrap lg:px-0">
              {DIET_FILTERS.map((filter) => {
                const isOn = diets.includes(filter.id);
                return (
                  <Chip
                    key={filter.id}
                    kind="filter"
                    selected={isOn}
                    onClick={() => toggleDiet(filter.id)}
                    title={
                      isOn
                        ? `${filter.label} filter on — tap to remove`
                        : `Filter results to ${filter.label.toLowerCase()} foods`
                    }
                  >
                    {isOn && <Check aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={3} />}
                    {filter.label}
                  </Chip>
                );
              })}
            </div>
            {allergies.length > 0 && (
              <p className="mt-2 text-xs text-ink-muted">
                Hiding recipes with: {allergies.join(", ")}.
              </p>
            )}
            {(likes.length > 0 || dislikes.length > 0) && (
              <p className="mt-1 text-xs text-ink-muted">
                Your thumbs tune this list — liked recipes rank first, &ldquo;Not for
                me&rdquo; sinks to the end.
              </p>
            )}
          </div>

          {hasRecipeFilters && (
            <div className="flex flex-col gap-3 rounded-inner border border-hairline bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-normal text-ink-muted">
                <span className="font-bold text-ink">{results.length}</span> match
                {results.length === 1 ? "" : "es"} visible
                {mealFilter !== "All" ? ` for ${mealFilter.toLowerCase()}` : ""}.
                {highProteinCount > 0 ? ` ${highProteinCount} are 30g+ protein.` : " Try loosening filters for more protein options."}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="shrink-0 self-start sm:self-center"
                onClick={() => {
                  setQuery("");
                  setMealFilter("All");
                  diets.forEach((diet) => toggleDiet(diet));
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
        </div>

        <aside className="min-w-0 space-y-3 lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Matches" value={results.length.toLocaleString()} />
            <StatTile label="Quick" value={quickCount.toLocaleString()} />
            <StatTile label="30g+ protein" value={highProteinCount.toLocaleString()} />
          </div>
          {featured && (
            <button
              type="button"
              onClick={() => openRecipeDialog(featured)}
              className="fw-press block w-full rounded-card border border-mint-line bg-mint-block p-4 text-left transition-colors hover:border-primary-300 md:p-[18px]"
            >
              <span className="type-eyebrow block text-primary-700">Best fit</span>
              <span className="mt-2 block break-words type-statement text-ink">{featured.title}</span>
              <span className="mt-2 flex flex-wrap items-center gap-x-2 text-[13px] text-neutral-600">
                <span>{featured.meal}</span>
                <span aria-hidden="true">·</span>
                <span>{featured.minutes} min</span>
                <ArrowRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-primary-700" strokeWidth={2.4} />
              </span>
            </button>
          )}
        </aside>

        <div className="min-w-0 space-y-3.5 lg:col-start-1 lg:row-start-2">
          {results.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No recipes match these filters yet."
              description="Try a different search term or turn off a diet filter to see more."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pt-1">
                <div className="min-w-0">
                  <h2 className="type-eyebrow text-primary-700">
                    {`${results.length.toLocaleString()} ${results.length === 1 ? "recipe" : "recipes"}`}
                  </h2>
                  {results.length > visibleCount && (
                    <p className="mt-1.5 text-xs text-ink-muted">
                      {`Showing the first ${visibleResults.length.toLocaleString()}.`}
                    </p>
                  )}
                </div>
                {quickCount > 0 && (
                  <Tag variant="info" size="sm" dot>
                    {quickCount.toLocaleString()} under 15 min
                  </Tag>
                )}
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {visibleResults.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    onOpen={openRecipeDialog}
                    planStatus={planStatusFor(recipe)}
                    fit={recipe.perServing.calories <= leftToday.calories ? "fits" : "over"}
                  />
                ))}
              </div>
              {results.length > visibleCount && (
                <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3 pt-2">
                  <ProgressMeter
                    className="w-full"
                    size="sm"
                    value={visibleResults.length}
                    target={results.length}
                    color="var(--color-primary-500)"
                    label={`Showing ${visibleResults.length} of ${results.length} matching recipes`}
                  />
                  <p className="text-xs text-ink-muted">
                    <span className="font-bold text-ink">{visibleResults.length.toLocaleString()}</span> of{" "}
                    <span className="font-bold text-ink">{results.length.toLocaleString()}</span> shown
                  </p>
                  <Button type="button" variant="secondary" size="lg" onClick={showMore}>
                    Show {Math.min(RECIPE_BATCH_SIZE, results.length - visibleCount)} more of{" "}
                    {results.length - visibleCount} remaining
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {openRecipe && (
        <RecipeDetail
          recipe={openRecipe}
          onClose={closeRecipeDialog}
          remaining={{ calories: leftToday.calories, protein: leftToday.protein }}
        />
      )}
    </div>
  );
}
