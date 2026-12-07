"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { FacetBar, FacetChoices, SortControl, type Facet } from "@/components/patterns/facet-bar";
import { FilterPanel } from "@/components/patterns/filter-panel";
import { MD_UP, useMediaQuery } from "@/components/patterns/use-media-query";
import { cn } from "@/lib/utils/cn";
import { RecipeCard, type RecipePlanStatus } from "@/components/recipes/recipe-card";
import { RecipeDetail, RecipeDetailPane, RecipeQuickSheet } from "@/components/recipes/recipe-detail";
import {
  BestFitBanner,
  BestFitBlock,
  COLLECTION_SUBJECT,
  CollectionsGrid,
  CookedList,
  DietFacetContent,
  FitsToggleRow,
  LeftTodayCard,
  LeftTodayLine,
  LikedEmpty,
  MealRadioRows,
  RecipesEmpty,
  SectionHead,
  TimeFacetContent,
  type CollectionTile,
  type CookedEntry,
} from "@/components/recipes/recipe-sections";
import { useRecipeActions } from "@/components/recipes/use-recipe-actions";
import { RECIPES, applyRecipeFilters, searchRecipes, type Recipe } from "@/lib/recipes-data";
import {
  CALORIE_CHOICES,
  COLLECTION_LABEL,
  EMPTY_FACETS,
  PROTEIN_CHOICES,
  RECIPE_MEALS,
  RECIPE_SORTS,
  TIME_CHOICES,
  bestFitForNextMeal,
  countWith,
  describeClash,
  emptyStateFixes,
  filterRecipes,
  sortRecipes,
  timeHistogram,
  titleKey,
  type BrowseContext,
  type CollectionId,
  type FacetFix,
  type RecipeFacets,
  type RecipeSort,
} from "@/lib/recipe-browse";
import { usePreferences, rankByPreference, DIET_FILTERS, type DietFilter } from "@/lib/use-preferences";
import { loadRecentDays, useDayBudget, useDayLog } from "@/lib/use-day-log";
import { getMealPlanSnapshot, plannedMealFromRecipe, setPlanMeal, useMealPlan } from "@/lib/use-meal-plan";
import { readPlanPick, savePendingPlanUndo, type PlanPick } from "@/lib/plan-pick";
import { useGroceryList } from "@/lib/use-grocery-list";
import { DEFAULT_TARGETS, formatMealType, remaining, sumMeals, type MealType } from "@/lib/fuelwell-data";
import { nextOpenMeal } from "@/lib/next-open-meal";
import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { useIsNewPreviewUser } from "@/lib/preview-user-kind";
import { formatWeekday } from "@/lib/calendar-day";

const RECIPE_BATCH_SIZE = 12;
const XL_UP = "(min-width: 80rem)";
const PUSHED_RECIPE_KEY = "fuelwell:recipes-pushed-entry";
const RECIPE_NOUN = { one: "recipe", other: "recipes" };
type View = "all" | "yours";
type SortChoice = RecipeSort | "match";

function toGoLine(loggedTypes: MealType[], now: Date) {
  const next = nextOpenMeal(loggedTypes, now);
  const order: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
  const open = order.slice(order.indexOf(next)).filter((type) => !loggedTypes.includes(type));
  if (open.length === 0) return "Every meal logged";
  const names = open.map((type) => (type === "snack" ? "a snack" : formatMealType(type)));
  const joined = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)} to go`;
}

export default function RecipesPage() {
  const [query, setQuery] = useState("");
  const [facets, setFacets] = useState<RecipeFacets>(EMPTY_FACETS);
  const [sortChoice, setSortChoice] = useState<SortChoice | null>(null);
  const [view, setView] = useState<View>("all");
  const [openRecipe, setOpenRecipe] = useState<Recipe | null>(null);
  const [quickRecipe, setQuickRecipe] = useState<Recipe | null>(null);
  const [bestBusy, setBestBusy] = useState(false);
  const [cooked, setCooked] = useState<CookedEntry[] | null>(null);
  const [now] = useState(() => new Date());
  const [pick, setPick] = useState<PlanPick | null>(null);
  const [pickError, setPickError] = useState("");
  const router = useRouter();
  const { diets, allergies, likes, dislikes, toggleDiet } = usePreferences();
  const { meals, targets } = useDayLog();
  const budget = useDayBudget();
  const preview = usePreviewIdentity();
  const newPreviewUser = useIsNewPreviewUser();
  const { days } = useMealPlan();
  const { items: groceryItems } = useGroceryList();
  const actions = useRecipeActions();
  const xl = useMediaQuery(XL_UP);
  const md = useMediaQuery(MD_UP);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const meal = params.get("meal");
    const planPick = readPlanPick(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time URL read on mount, as below */
    if (meal && (RECIPE_MEALS as readonly string[]).includes(meal)) setFacets((current) => ({ ...current, meal: meal as Recipe["meal"] }));
    if (params.get("fit") === "1") setFacets((current) => ({ ...current, fitsToday: true }));
    if (planPick) setPick(planPick);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // True while the open recipe sits on a history entry this page pushed, so Back
  // closes it and the close button steps back instead of leaving a dead entry.
  // Mirrored in sessionStorage because a reload keeps the entry but not the ref.
  const pushedRecipe = useRef(false);

  function rememberPushed(pushed: boolean) {
    pushedRecipe.current = pushed;
    try {
      if (pushed) window.sessionStorage.setItem(PUSHED_RECIPE_KEY, "1");
      else window.sessionStorage.removeItem(PUSHED_RECIPE_KEY);
    } catch {
      // Without storage a reload falls back to closing in place.
    }
  }

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("recipe");
    const match = requested ? RECIPES.find((candidate) => candidate.id === requested) : undefined;
    let stored = false;
    try {
      stored = window.sessionStorage.getItem(PUSHED_RECIPE_KEY) === "1";
    } catch {
      stored = false;
    }
    // The ref survives the dev double mount, whose cleanup below clears storage.
    rememberPushed(Boolean(match) && (pushedRecipe.current || stored));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time URL read on mount, same pattern as signup/page.tsx
    if (match) setOpenRecipe(match);

    function onPopState() {
      const now = new URLSearchParams(window.location.search).get("recipe");
      const shown = now ? RECIPES.find((candidate) => candidate.id === now) ?? null : null;
      rememberPushed(shown !== null);
      setOpenRecipe(shown);
    }
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      // Leaving Recipes: a later link straight to a recipe must close in place.
      try {
        window.sessionStorage.removeItem(PUSHED_RECIPE_KEY);
      } catch {
        // Nothing stored.
      }
    };
  }, []);

  function pickQuery() {
    return pick ? `meal=${pick.slot}&planDay=${pick.iso}&planSlot=${pick.slot}` : "";
  }

  function openRecipeDetail(recipe: Recipe) {
    setOpenRecipe(recipe);
    const url = `/app/recipes?recipe=${recipe.id}${pick ? `&${pickQuery()}` : ""}`;
    // Moving between recipes reuses the one entry, so a single Back returns to the list.
    if (pushedRecipe.current) {
      window.history.replaceState(null, "", url);
    } else {
      window.history.pushState(null, "", url);
      rememberPushed(true);
    }
  }

  function closeRecipeDetail() {
    if (pushedRecipe.current) {
      window.history.back();
      return;
    }
    setOpenRecipe(null);
    window.history.replaceState(null, "", pick ? `/app/recipes?${pickQuery()}` : "/app/recipes");
  }

  const pickDay = pick ? days.find((day) => day.iso === pick.iso) : undefined;
  const pickName = pick && pickDay ? `${pickDay.label} ${pick.slot.toLowerCase()}` : "";

  async function applyPick(recipe: Recipe) {
    if (!pick) return;
    const day = getMealPlanSnapshot().days.find((candidate) => candidate.iso === pick.iso);
    if (!day) {
      setPickError("That day is no longer in your plan.");
      return;
    }
    const previous = day.meals.find((meal) => meal.slot === pick.slot) ?? null;
    const result = await setPlanMeal(day.id, pick.slot, plannedMealFromRecipe(pick.slot, recipe, "added"));
    if (!result.ok) {
      setPickError(`Plan was not saved: ${result.error}`);
      return;
    }
    savePendingPlanUndo({ ...pick, dayId: day.id, previous, message: `${day.label} ${pick.slot.toLowerCase()} set to ${recipe.title}` });
    router.push(`/app/meal-plan?day=${pick.iso}`);
  }

  const planned = useMemo(() => {
    const byTitle = new Map<string, { status: RecipePlanStatus; recipeId?: string }>();
    for (const day of days) {
      for (const meal of day.meals) {
        if (meal.status === "open") continue;
        const key = titleKey(meal.title);
        if (!byTitle.has(key)) byTitle.set(key, { status: { label: `In plan · ${day.label}`, href: "/app/meal-plan" }, recipeId: meal.recipeId });
      }
    }
    return byTitle;
  }, [days]);
  const loggedTitles = useMemo(() => {
    const names = new Set<string>();
    for (const meal of meals) {
      names.add(titleKey(meal.name));
      meal.items.forEach((item) => names.add(titleKey(item.name)));
    }
    return names;
  }, [meals]);
  const planStatusFor = (recipe: Recipe): RecipePlanStatus | null => {
    const key = titleKey(recipe.title);
    if (loggedTitles.has(key)) return { label: "Logged today", href: "/app/log" };
    return planned.get(key)?.status ?? null;
  };

  const todayTotals = sumMeals(meals);
  // Every kcal-left figure reads the day budget. Until it loads, only the default sample
  // user is shown the sample targets; a member or a new preview user never is (re-audit B6).
  const effectiveTargets = budget.loaded ? budget.context.targets : preview && !newPreviewUser ? targets : DEFAULT_TARGETS;
  const left = {
    calories: remaining(todayTotals.calories, effectiveTargets.calories),
    protein: remaining(todayTotals.protein, effectiveTargets.protein),
    carbs: remaining(todayTotals.carbs, effectiveTargets.carbs),
    fat: remaining(todayTotals.fat, effectiveTargets.fat),
  };
  const loggedTypes = useMemo(() => Array.from(new Set(meals.map((meal) => meal.mealType))), [meals]);
  const groceryNames = useMemo(() => groceryItems.map((item) => item.name), [groceryItems]);
  const ctx: BrowseContext = { diets, left, groceryNames };
  const scoreCtx = { left, loggedTypes, likes, now };

  const basePool = useMemo(() => applyRecipeFilters(RECIPES, [], allergies), [allergies]);
  const searchPool = useMemo(() => applyRecipeFilters(searchRecipes(query), [], allergies), [query, allergies]);
  const filtered = filterRecipes(searchPool, facets, ctx);
  const sort: SortChoice = sortChoice ?? (query.trim() ? "match" : "best");
  const results = rankByPreference(
    sort === "match" ? filtered : sortRecipes(filtered, sort, scoreCtx),
    (recipe) => recipe.id,
    { likes, dislikes },
  );

  const filtersActive = Boolean(query.trim()) || diets.length > 0 || Object.values(facets).some((value) => value !== null && value !== false);
  const filterKey = JSON.stringify([query, facets, diets, allergies, sort, view]);
  const [batch, setBatch] = useState({ key: filterKey, count: RECIPE_BATCH_SIZE });
  const visibleCount = batch.key === filterKey ? batch.count : RECIPE_BATCH_SIZE;
  const visibleResults = results.slice(0, visibleCount);
  const hasMore = results.length > visibleCount;
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setBatch({ key: filterKey, count: visibleCount + RECIPE_BATCH_SIZE });
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [filterKey, visibleCount, hasMore]);

  const bestFit = useMemo(() => {
    const skip = new Set<string>([...loggedTitles, ...planned.keys()]);
    return bestFitForNextMeal(applyRecipeFilters(basePool, diets, []), {
      left,
      loggedTypes,
      likes,
      dislikes,
      skipTitles: skip,
      now,
    });
    // left is derived from meals and targets, which the other deps cover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePool, diets, loggedTitles, planned, loggedTypes, likes, dislikes, now, left.calories, left.protein, left.carbs, left.fat]);

  /* ---------------------------------------------------------------- facets -- */

  const patch = (next: Partial<RecipeFacets>) => setFacets((current) => ({ ...current, ...next }));
  const count = (next: Partial<RecipeFacets>) => countWith(searchPool, facets, ctx, next);
  const clearAll = () => {
    setFacets(EMPTY_FACETS);
    setQuery("");
    diets.forEach((diet) => toggleDiet(diet));
  };

  const mealChoices = RECIPE_MEALS.map((meal) => ({ value: meal, label: meal, count: count({ meal }) }));
  const timeChoices = [
    ...TIME_CHOICES.map((minutes) => ({ value: String(minutes), label: `Up to ${minutes}`, count: count({ maxMinutes: minutes }) })),
    { value: "any", label: "Any", count: count({ maxMinutes: null }) },
  ];
  const proteinChoices = PROTEIN_CHOICES.map((grams) => ({ value: String(grams), label: `${grams}g`, count: count({ minProtein: grams }) }));
  const calorieChoices = CALORIE_CHOICES.map((kcal) => ({ value: String(kcal), label: `Up to ${kcal}`, count: count({ maxCalories: kcal }) }));
  const dietChoices = DIET_FILTERS.map((filter) => {
    const nextDiets: DietFilter[] = diets.includes(filter.id) ? diets : [...diets, filter.id];
    return {
      value: filter.id,
      label: filter.id === "high-protein" ? "High protein 30g+" : filter.label,
      count: countWith(searchPool, facets, ctx, {}, nextDiets),
    };
  });
  const histogram = timeHistogram(filterRecipes(searchPool, { ...facets, maxMinutes: null }, ctx));

  const valueLabels = {
    meal: facets.meal ?? undefined,
    time: facets.maxMinutes !== null ? `Up to ${facets.maxMinutes} min` : undefined,
    protein: facets.minProtein !== null ? `${facets.minProtein}g+ protein` : undefined,
    calories: facets.maxCalories !== null ? `Up to ${facets.maxCalories} kcal` : undefined,
    fits: facets.fitsToday ? "Fits today" : undefined,
  };
  const eyebrowExcept = (id: string) =>
    [
      id !== "meal" && valueLabels.meal,
      id !== "time" && valueLabels.time,
      id !== "protein" && valueLabels.protein,
      id !== "calories" && valueLabels.calories,
    ]
      .filter(Boolean)
      .join(" · ") || undefined;

  const dietNames = diets.map((diet) => DIET_FILTERS.find((filter) => filter.id === diet)?.label ?? diet);
  const dietValueLabel = dietNames.length === 0 ? undefined : dietNames.length === 1 ? dietNames[0] : `${dietNames[0]} +${dietNames.length - 1}`;

  const facetList: Facet[] = [
    ...(facets.collection
      ? [
          {
            id: "collection",
            label: "Collection",
            valueLabel: COLLECTION_LABEL[facets.collection],
            onClear: () => patch({ collection: null }),
            content: (
              <FacetChoices
                label="Collection"
                mode="single"
                choices={(Object.keys(COLLECTION_LABEL) as CollectionId[]).map((id) => ({ value: id, label: COLLECTION_LABEL[id], count: count({ collection: id }) }))}
                selected={[facets.collection]}
                onChange={(next) => patch({ collection: (next[0] as CollectionId) ?? null })}
              />
            ),
          },
        ]
      : []),
    {
      id: "meal",
      label: "Meal",
      valueLabel: valueLabels.meal,
      eyebrow: eyebrowExcept("meal"),
      onClear: () => patch({ meal: null }),
      content: (
        <FacetChoices
          label="Meal"
          mode="single"
          choices={mealChoices}
          selected={facets.meal ? [facets.meal] : []}
          onChange={(next) => patch({ meal: (next[0] as Recipe["meal"]) ?? null })}
        />
      ),
      panelContent: (
        <MealRadioRows
          choices={[{ value: "all", label: "All", count: count({ meal: null }) }, ...mealChoices]}
          value={facets.meal ?? "all"}
          onChange={(value) => patch({ meal: value === "all" ? null : (value as Recipe["meal"]) })}
        />
      ),
    },
    {
      id: "time",
      label: "Time",
      valueLabel: valueLabels.time,
      eyebrow: eyebrowExcept("time"),
      onClear: () => patch({ maxMinutes: null }),
      content: (
        <TimeFacetContent histogram={histogram} maxMinutes={facets.maxMinutes} choices={timeChoices} onChange={(maxMinutes) => patch({ maxMinutes })} />
      ),
      panelContent: (
        <TimeFacetContent compact histogram={histogram} maxMinutes={facets.maxMinutes} choices={timeChoices} onChange={(maxMinutes) => patch({ maxMinutes })} />
      ),
    },
    {
      id: "protein",
      label: "Protein",
      valueLabel: valueLabels.protein,
      eyebrow: eyebrowExcept("protein"),
      onClear: () => patch({ minProtein: null }),
      content: (
        <FacetChoices
          label="Protein per serving, at least"
          mode="single"
          choices={proteinChoices}
          selected={facets.minProtein !== null ? [String(facets.minProtein)] : []}
          onChange={(next) => patch({ minProtein: next[0] ? Number(next[0]) : null })}
        />
      ),
    },
    {
      id: "diet",
      label: "Diet",
      valueLabel: dietValueLabel,
      eyebrow: eyebrowExcept("diet"),
      onClear: () => diets.forEach((diet) => toggleDiet(diet)),
      content: <DietFacetContent choices={dietChoices} selected={diets} onToggle={toggleDiet} />,
      panelContent: <DietFacetContent rows choices={dietChoices} selected={diets} onToggle={toggleDiet} />,
    },
    {
      id: "calories",
      label: "Calories",
      valueLabel: valueLabels.calories,
      eyebrow: eyebrowExcept("calories"),
      onClear: () => patch({ maxCalories: null }),
      content: (
        <FacetChoices
          label="Calories per serving, at most"
          mode="single"
          choices={calorieChoices}
          selected={facets.maxCalories !== null ? [String(facets.maxCalories)] : []}
          onChange={(next) => patch({ maxCalories: next[0] ? Number(next[0]) : null })}
        />
      ),
    },
    {
      id: "fits",
      label: "Fits today",
      valueLabel: valueLabels.fits,
      onClear: () => patch({ fitsToday: false }),
      content: <FitsToggleRow checked={facets.fitsToday} onChange={(fitsToday) => patch({ fitsToday })} left={left} count={count({ fitsToday: true })} />,
    },
  ];
  const panelFacets = facetList.filter((facet) => facet.id !== "fits");

  const sortOptions = query.trim() ? [{ value: "match" as SortChoice, label: "Best match first" }, ...RECIPE_SORTS] : RECIPE_SORTS;
  const sortControl = { value: sort, options: sortOptions, onChange: (value: SortChoice) => setSortChoice(value) };

  /* ----------------------------------------------------------- collections -- */

  const tiles: CollectionTile[] = [
    { id: "quick", label: "Up to 15 min", subject: COLLECTION_SUBJECT.quick, count: countWith(basePool, EMPTY_FACETS, ctx, { maxMinutes: 15 }), apply: () => setFacets({ ...EMPTY_FACETS, maxMinutes: 15 }) },
    { id: "protein", label: "40g+ protein", subject: COLLECTION_SUBJECT.protein, count: countWith(basePool, EMPTY_FACETS, ctx, { minProtein: 40 }), apply: () => setFacets({ ...EMPTY_FACETS, minProtein: 40 }) },
    ...(["grocery", "no-cook", "post-workout", "batch"] as CollectionId[]).map((id) => ({
      id,
      label: COLLECTION_LABEL[id],
      subject: COLLECTION_SUBJECT[id],
      count: countWith(basePool, EMPTY_FACETS, ctx, { collection: id }),
      apply: () => setFacets({ ...EMPTY_FACETS, collection: id }),
    })),
  ];

  /* ----------------------------------------------------------------- yours -- */

  const plannedRecipes = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ recipe: Recipe; status: RecipePlanStatus }> = [];
    for (const [key, entry] of planned) {
      const recipe = RECIPES.find((candidate) => (entry.recipeId ? candidate.id === entry.recipeId : false)) ?? RECIPES.find((candidate) => titleKey(candidate.title) === key);
      if (recipe && !seen.has(recipe.id)) {
        seen.add(recipe.id);
        out.push({ recipe, status: entry.status });
      }
    }
    return out;
  }, [planned]);
  const likedRecipes = useMemo(() => RECIPES.filter((recipe) => likes.includes(recipe.id)), [likes]);

  useEffect(() => {
    if (view !== "yours") return;
    let cancelled = false;
    void loadRecentDays(7).then((recent) => {
      if (cancelled) return;
      const byTitle = new Map(RECIPES.map((recipe) => [titleKey(recipe.title), recipe]));
      const seen = new Set<string>();
      const entries: CookedEntry[] = [];
      recent.forEach((day, index) => {
        const sorted = [...day.meals].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
        for (const meal of sorted) {
          const recipe = byTitle.get(titleKey(meal.name));
          if (!recipe || seen.has(recipe.id)) continue;
          seen.add(recipe.id);
          const dayName = index === 0 ? "today" : index === 1 ? "yesterday" : formatWeekday(day.date, "short");
          entries.push({ recipe, slot: meal.mealType, when: `${formatMealType(meal.mealType)} ${dayName}` });
        }
      });
      setCooked(entries);
    });
    return () => {
      cancelled = true;
    };
  }, [view, meals]);

  const yoursCount = new Set([...plannedRecipes.map((entry) => entry.recipe.id), ...(cooked ?? []).map((entry) => entry.recipe.id), ...likedRecipes.map((recipe) => recipe.id)]).size;

  /* --------------------------------------------------------------- actions -- */

  const logBest = async (recipe: Recipe, slot: MealType) => {
    setBestBusy(true);
    await actions.logRecipe(recipe, slot);
    setBestBusy(false);
  };
  const applyFix = (fix: FacetFix) => {
    if (fix.clearQuery) setQuery("");
    if (fix.diets) for (const diet of diets) if (!fix.diets.includes(diet)) toggleDiet(diet);
    patch(fix.patch);
  };

  const detailProps = {
    left,
    groceryNames,
    actions,
    pick: pick && pickDay ? { label: `Use for ${pick.slot.toLowerCase()}`, onPick: applyPick } : undefined,
  };
  const paneShowsBestFit = xl && view === "all" && !openRecipe && !filtersActive && Boolean(bestFit);
  const paneRecipe = xl && view === "all" ? (openRecipe ?? (paneShowsBestFit ? bestFit!.recipe : results[0]) ?? null) : null;
  const searchField = { value: query, onChange: setQuery, placeholder: "Search recipes" };

  const list = (
    <div className="flex min-w-0 flex-col gap-3">
      {results.length === 0 ? (
        <RecipesEmpty
          clash={describeClash(facets, diets, query)}
          fixes={emptyStateFixes(applyRecipeFilters(RECIPES, [], allergies), searchPool, facets, ctx, query)}
          onFix={applyFix}
          onClearAll={clearAll}
        />
      ) : (
        <>
          <ul className="grid min-w-0 gap-3 md:grid-cols-2 md:gap-4">
            {visibleResults.map((recipe) => (
              <li key={recipe.id} className="min-w-0">
                <RecipeCard
                  recipe={recipe}
                  layout={md ? "card" : "row"}
                  left={left}
                  onOpen={openRecipeDetail}
                  onAdd={setQuickRecipe}
                  planStatus={planStatusFor(recipe)}
                  selected={paneRecipe?.id === recipe.id}
                />
              </li>
            ))}
            {hasMore && (
              <li aria-hidden="true" className="flex min-h-[118px] overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
                <Skeleton className="w-24 shrink-0 rounded-none" />
                <div className="flex flex-1 flex-col justify-center gap-2.5 px-4">
                  <Skeleton className="h-5 w-3/5 rounded-full" />
                  <Skeleton className="h-3.5 w-2/5 rounded-full" />
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              </li>
            )}
          </ul>
          <div ref={sentinel} aria-hidden="true" />
          <p className="type-meta text-center text-ink-muted" aria-live="polite">
            {hasMore
              ? `${visibleResults.length.toLocaleString()} of ${results.length.toLocaleString()} shown · more load as you scroll`
              : `All ${results.length.toLocaleString()} shown`}
          </p>
          {hasMore && (
            <button
              type="button"
              className="sr-only focus:not-sr-only focus:mx-auto focus:rounded-full focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-700"
              onClick={() => setBatch({ key: filterKey, count: visibleCount + RECIPE_BATCH_SIZE })}
            >
              Load {RECIPE_BATCH_SIZE} more recipes
            </button>
          )}
        </>
      )}
    </div>
  );

  const yoursView = (
    <div className="flex min-w-0 flex-col gap-5">
      <section aria-labelledby="yours-plan" className="flex flex-col gap-2.5">
        <SectionHead id="yours-plan" title="In plan this week" count={plannedRecipes.length} />
        {plannedRecipes.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing planned yet. Add a recipe to the plan from its sheet.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {plannedRecipes.map(({ recipe, status }) => (
              <li key={recipe.id}>
                <RecipeCard recipe={recipe} left={left} onOpen={openRecipeDetail} onAdd={setQuickRecipe} planStatus={status} showFit={false} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="yours-cooked" className="flex flex-col gap-2.5">
        <SectionHead id="yours-cooked" title="Cooked this week" count={cooked?.length ?? 0} />
        {cooked === null ? (
          <Skeleton className="h-16 w-full rounded-card" />
        ) : cooked.length === 0 ? (
          <p className="text-sm text-ink-muted">Recipes you log show here for a week, ready to log again.</p>
        ) : (
          <CookedList entries={cooked} onOpen={openRecipeDetail} onLog={(entry) => void actions.logRecipe(entry.recipe, entry.slot)} />
        )}
      </section>
      <section aria-labelledby="yours-liked" className="flex flex-col gap-2.5">
        <SectionHead id="yours-liked" title="Liked" count={likedRecipes.length} />
        {likedRecipes.length === 0 ? (
          <LikedEmpty />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {likedRecipes.map((recipe) => (
              <li key={recipe.id}>
                <RecipeCard recipe={recipe} left={left} onOpen={openRecipeDetail} onAdd={setQuickRecipe} planStatus={planStatusFor(recipe)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  const activeSummary = [valueLabels.meal, valueLabels.time, valueLabels.protein, valueLabels.calories, valueLabels.fits, facets.collection && COLLECTION_LABEL[facets.collection], ...diets.map((diet) => DIET_FILTERS.find((d) => d.id === diet)?.label)]
    .filter(Boolean)
    .join(" · ");

  const viewSwitch = (
    <SegmentedControl
      label="Recipe view"
      value={view}
      onValueChange={setView}
      options={[
        { value: "all", label: <>All recipes <span className="font-semibold text-ink-muted">{RECIPES.length}</span></> },
        { value: "yours", label: <>Yours <span className="font-semibold text-ink-muted">{yoursCount}</span></> },
      ]}
    />
  );

  return (
    <div className="flex flex-col gap-4 px-4 pt-2 pb-4 md:gap-5 md:px-9 md:py-8">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="type-display min-w-0 text-ink">Recipes</h1>
          <div className="flex shrink-0 items-center gap-3">
            {md && <div className="w-[300px]">{viewSwitch}</div>}
            <Link
              href="/app/meal-plan"
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm, "shrink-0 px-3.5")}
            >
              <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
              Open meal plan
            </Link>
          </div>
        </div>
        <p className="type-verdict text-primary-700">Ranked against what&apos;s left today.</p>
      </header>

      {pick && pickDay && (
        <div role="status" className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-card bg-mint-block px-4 py-3 ring-1 ring-inset ring-primary-100">
          <p className="min-w-0 text-[15px] text-ink">
            Picking a recipe for <b className="font-bold">{pickName}</b>. Open one and tap Use.
          </p>
          <Link
            href={`/app/meal-plan?day=${pick.iso}`}
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm, "shrink-0 px-3.5")}
          >
            Back to plan
          </Link>
        </div>
      )}
      {pickError && (
        <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
          {pickError}
        </p>
      )}

      {md ? (
        <LeftTodayLine left={left} targets={effectiveTargets} toGo={toGoLine(loggedTypes, now)} />
      ) : (
        <div className="flex flex-col gap-3">
          <LeftTodayCard left={left} targets={effectiveTargets} toGo={toGoLine(loggedTypes, now)} />
          {viewSwitch}
        </div>
      )}

      {view === "yours" ? (
        yoursView
      ) : (
        <div
          className={cn(
            "flex min-w-0 flex-col gap-4 md:grid md:items-start md:gap-6",
            xl ? "md:grid-cols-[250px_minmax(0,1fr)_minmax(320px,370px)]" : "md:grid-cols-[250px_minmax(0,1fr)]",
          )}
        >
          {md && (
            <FilterPanel
              title="Filters"
              facets={panelFacets}
              search={searchField}
              onClearAll={clearAll}
              footer={<FitsToggleRow checked={facets.fitsToday} onChange={(fitsToday) => patch({ fitsToday })} left={left} />}
            />
          )}
          <div className="flex min-w-0 flex-col gap-4">
            {!md && (
              <FacetBar
                bleed
                search={searchField}
                facets={facetList}
                resultCount={results.length}
                resultNoun={RECIPE_NOUN}
                sort={sortControl}
                onClearAll={clearAll}
              />
            )}
            <div className="hidden min-h-9 items-center justify-between gap-3 text-[13px] text-ink-muted md:flex">
              <p className="min-w-0" aria-live="polite">
                <b className="font-bold text-ink">
                  {results.length.toLocaleString()} {results.length === 1 ? "recipe" : "recipes"}
                </b>
                {activeSummary && <span> · {activeSummary}</span>}
                {filtersActive && (
                  <button type="button" onClick={clearAll} className="ml-2 font-bold text-primary-700 hover:text-primary-800">
                    Clear
                  </button>
                )}
              </p>
              <SortControl sort={sortControl} />
            </div>
            {!filtersActive && (
              <>
                {!xl && <BestFitBlock pick={bestFit} left={left} busy={bestBusy} onLog={logBest} onOpen={openRecipeDetail} />}
                <CollectionsGrid tiles={tiles} compact={md} />
                {!md && <h2 className="type-eyebrow text-primary-700">All recipes, best fit first</h2>}
              </>
            )}
            {list}
          </div>
          {xl && paneRecipe && (
            <RecipeDetailPane
              key={paneRecipe.id}
              recipe={paneRecipe}
              planStatus={planStatusFor(paneRecipe)}
              banner={paneShowsBestFit && bestFit ? <BestFitBanner pick={bestFit} /> : undefined}
              {...detailProps}
            />
          )}
        </div>
      )}

      {openRecipe && !paneRecipe && (
        <RecipeDetail key={openRecipe.id} recipe={openRecipe} onClose={closeRecipeDetail} planStatus={planStatusFor(openRecipe)} {...detailProps} />
      )}
      {quickRecipe && (
        <RecipeQuickSheet recipe={quickRecipe} open onOpenChange={(next) => !next && setQuickRecipe(null)} actions={actions} />
      )}
      {actions.toasts}
    </div>
  );
}

