"use client";

import { forwardRef, useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, Plus, Search, SearchX, X, Zap } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { FacetBar, FacetChoices, type Facet } from "@/components/patterns/facet-bar";
import { cn } from "@/lib/utils/cn";
import { FOOD_CATEGORIES, FOOD_COUNT, FOOD_DATABASE, searchFoods, type FoodItem } from "@/lib/food-database";
import { rankByPreference, usePreferences, DIET_FILTERS, type DietFilter } from "@/lib/use-preferences";
import { cleanServingLabel, portionTotals, standardServing } from "@/lib/log/meal-tray";
import type { MacroTotals } from "@/lib/fuelwell-data";
import { filterFoodList, type FoodFilters, type MineFilter, type FoodSort } from "@/lib/log/food-filters";

/** The search field shared by phone and desktop. */
export const FoodSearchField = forwardRef<
  HTMLInputElement,
  { value: string; onChange: (value: string) => void; className?: string }
>(function FoodSearchField({ value, onChange, className }, ref) {
  const label = `Search ${FOOD_COUNT.toLocaleString()} foods`;
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted"
        strokeWidth={2}
      />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        enterKeyHint="search"
        className={cn(
          "h-[52px] w-full min-w-0 appearance-none rounded-full bg-surface pl-11 text-base text-ink ring-2 ring-inset ring-primary-500 transition-shadow placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! [&::-webkit-search-cancel-button]:hidden",
          value ? "pr-14" : "pr-4",
        )}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="fw-press absolute right-1 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:bg-page hover:text-ink"
        >
          <X className="size-4" strokeWidth={2.4} aria-hidden="true" />
        </button>
      )}
    </div>
  );
});

const SORTS: { value: FoodSort; label: string }[] = [
  { value: "best", label: "Best match" },
  { value: "protein", label: "Most protein" },
  { value: "kcal", label: "Fewest kcal" },
];

const MINE: { value: MineFilter; label: string }[] = [
  { value: "all", label: "All foods" },
  { value: "favorites", label: "Favourites" },
  { value: "dislikes", label: "Dislikes" },
  { value: "recent", label: "Recently used" },
];

export const EMPTY_FILTERS: FoodFilters = { diets: [], group: "", mine: "all", estimates: true };

export function activeFilterCount(filters: FoodFilters) {
  return filters.diets.length + (filters.group ? 1 : 0) + (filters.mine === "all" ? 0 : 1) + (filters.estimates ? 0 : 1);
}

/**
 * Ranked results with Diet, Food group and Mine facets (LOG-03). Each row: tap opens the portion
 * sheet, the circle adds the standard serving to the meal tray, the bolt logs it on its own now.
 */
export function FoodSearch({
  query,
  mealWord,
  trayFoodIds,
  recentFoodIds,
  leftAfterTray,
  onOpen,
  onAdd,
  onRemove,
  onLogNow,
}: {
  query: string;
  mealWord: string;
  trayFoodIds: string[];
  recentFoodIds: string[];
  /** Calories and protein left after the tray, or null before targets load. */
  leftAfterTray: Pick<MacroTotals, "calories" | "protein"> | null;
  onOpen: (food: FoodItem) => void;
  onAdd: (food: FoodItem) => void;
  onRemove: (food: FoodItem) => void;
  onLogNow: (food: FoodItem) => void;
}) {
  const { likes, dislikes } = usePreferences();
  const [filters, setFilters] = useState<FoodFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<FoodSort>("best");
  const trimmed = query.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < 2;

  const base = useMemo(
    () => (trimmed.length >= 2 ? searchFoods(trimmed, 80) : FOOD_DATABASE.slice(0, 60)),
    [trimmed],
  );
  const mine = { likes, dislikes, recent: recentFoodIds };
  const filtered = filterFoodList(base, filters, mine, sort);
  const results = sort === "best" ? rankByPreference(filtered, (food) => food.id, { likes, dislikes }) : filtered;
  const countWith = (next: Partial<FoodFilters>) => filterFoodList(base, { ...filters, ...next }, mine, "best").length;

  const update = (next: Partial<FoodFilters>) => setFilters((current) => ({ ...current, ...next }));
  const groups = FOOD_CATEGORIES.map((group) => ({
    value: group.key,
    label: group.label,
    count: countWith({ group: group.key }),
  })).filter((group) => group.count > 0 || group.value === filters.group);

  const facets: Facet[] = [
    {
      id: "diet",
      label: "Diet",
      count: filters.diets.length + (filters.estimates ? 0 : 1),
      eyebrow: trimmed ? `Filter ${trimmed}` : "Filter foods",
      onClear: () => update({ diets: [], estimates: true }),
      content: (
        <div className="space-y-5">
          <FacetChoices
            label="Fits a goal"
            mode="multi"
            choices={DIET_FILTERS.map((diet) => ({
              value: diet.id,
              label: diet.label,
              count: countWith({ diets: filters.diets.includes(diet.id) ? filters.diets : [...filters.diets, diet.id] }),
            }))}
            selected={filters.diets}
            onChange={(values) => update({ diets: values as DietFilter[] })}
          />
          <FacetChoices
            label="Source"
            mode="single"
            choices={[
              { value: "database", label: "Food database only", count: countWith({ estimates: false }) },
              { value: "all", label: "Include estimates", count: countWith({ estimates: true }) },
            ]}
            selected={[filters.estimates ? "all" : "database"]}
            onChange={(values) => update({ estimates: values[0] !== "database" })}
          />
        </div>
      ),
    },
    {
      id: "group",
      label: "Food group",
      valueLabel: FOOD_CATEGORIES.find((group) => group.key === filters.group)?.label,
      eyebrow: trimmed ? `Filter ${trimmed}` : "Filter foods",
      onClear: () => update({ group: "" }),
      content: (
        <FacetChoices
          label="Food group"
          mode="single"
          choices={groups}
          selected={filters.group ? [filters.group] : []}
          onChange={(values) => update({ group: values[0] ?? "" })}
        />
      ),
    },
    {
      id: "mine",
      label: "Mine",
      valueLabel: filters.mine === "all" ? undefined : MINE.find((option) => option.value === filters.mine)?.label,
      eyebrow: "Your foods",
      onClear: () => update({ mine: "all" }),
      content: (
        <FacetChoices
          label="Show"
          mode="single"
          choices={MINE.map((option) => ({ ...option, count: countWith({ mine: option.value }) }))}
          selected={[filters.mine]}
          onChange={(values) => update({ mine: (values[0] as MineFilter) ?? "all" })}
        />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <FacetBar
        facets={facets}
        resultCount={tooShort ? 0 : results.length}
        resultNoun={{ one: "food", other: "foods" }}
        sort={{ value: sort, options: SORTS, onChange: setSort, title: "Sort foods" }}
        onClearAll={activeFilterCount(filters) > 0 ? () => setFilters(EMPTY_FILTERS) : undefined}
      />

      {tooShort ? (
        <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-4 text-center text-sm text-ink-muted">
          Type at least two letters to see matches.
        </p>
      ) : results.length === 0 ? (
        <EmptyState
          size="inline"
          icon={SearchX}
          title="No matches yet."
          description={
            activeFilterCount(filters) > 0
              ? "Clear a filter or try another word."
              : "Try another word, or add your own meal below."
          }
        />
      ) : (
        <ul aria-label="Food search results" className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          {results.map((food) => (
            <FoodRow
              key={food.id}
              food={food}
              inTray={trayFoodIds.includes(food.id)}
              mealWord={mealWord}
              leftAfterTray={leftAfterTray}
              onOpen={onOpen}
              onAdd={onAdd}
              onRemove={onRemove}
              onLogNow={onLogNow}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export function FoodRow({
  food,
  inTray,
  mealWord,
  leftAfterTray,
  onOpen,
  onAdd,
  onRemove,
  onLogNow,
  meta,
}: {
  food: FoodItem;
  inTray: boolean;
  mealWord: string;
  leftAfterTray: Pick<MacroTotals, "calories" | "protein"> | null;
  onOpen: (food: FoodItem) => void;
  onAdd: (food: FoodItem) => void;
  onRemove: (food: FoodItem) => void;
  onLogNow: (food: FoodItem) => void;
  meta?: string;
}) {
  const serving = standardServing(food);
  const totals = portionTotals(food, serving.amount);
  const estimate = food.category === "expanded_ingredients";
  // A fast double tap on + must not add and then remove: the second tap lands on the check while the first settles.
  const addedAt = useRef(0);
  return (
    <li className={cn("border-b border-hairline-soft last:border-b-0", inTray ? "bg-mint-block" : "hover:bg-page")}>
      <div className="flex min-w-0 items-center gap-1.5 py-2 pl-4 pr-2 md:gap-3">
        <button
          type="button"
          onClick={() => onOpen(food)}
          aria-label={`Choose portion of ${food.name}`}
          className="flex min-h-12 min-w-0 flex-1 flex-col justify-center rounded-inner text-left"
        >
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{food.name}</span>
          <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-muted">
            {inTray ? `Added to ${mealWord}` : meta ?? `${estimate ? "Estimate · " : ""}${cleanServingLabel(serving.label)}`}
            {" · "}
            <span aria-hidden="true" className="mr-1 inline-block size-1.5 rounded-full bg-sky-500 align-middle" />
            {totals.protein}g protein
          </span>
        </button>
        <span className="shrink-0 whitespace-nowrap text-right leading-none">
          <span className="type-figure text-[19px] text-ink md:text-[22px]">{totals.calories}</span>
          <span className="ml-0.5 text-[11px] text-ink-muted md:ml-1 md:text-xs">kcal</span>
        </span>
        <button
          type="button"
          onClick={() => onLogNow(food)}
          aria-label={`Log ${food.name} now, ${cleanServingLabel(serving.label)}`}
          title="Log it now on its own"
          className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-700 transition-colors hover:bg-primary-50"
        >
          <Zap className="size-[18px]" strokeWidth={2.2} aria-hidden="true" />
        </button>
        {inTray ? (
          <button
            type="button"
            onClick={() => {
              if (Date.now() - addedAt.current < 700) return;
              onRemove(food);
            }}
            aria-label={`Remove ${food.name} from ${mealWord}`}
            className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white transition-colors hover:bg-primary-800"
          >
            <Check className="size-[18px]" strokeWidth={2.6} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              addedAt.current = Date.now();
              onAdd(food);
            }}
            aria-label={`Add ${food.name} to ${mealWord}`}
            className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50"
          >
            <Plus className="size-[18px]" strokeWidth={2.6} aria-hidden="true" />
          </button>
        )}
      </div>
      {inTray && leftAfterTray && (
        <p className="flex items-center gap-1.5 pb-2.5 pl-4 pr-3 text-[13px] text-ink-muted">
          <CheckCircle2 className="size-4 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
          <span>
            In your {mealWord} ·{" "}
            <b className="font-bold text-primary-800">{leftAfterTray.calories.toLocaleString()} kcal</b> and{" "}
            <b className="font-bold text-primary-800">{leftAfterTray.protein}g protein</b> left
          </span>
        </p>
      )}
    </li>
  );
}
