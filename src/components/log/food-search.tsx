"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Search, SearchX, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ListCard } from "@/components/ui/list-card";
import { cn } from "@/lib/utils/cn";
import {
  FOOD_DATABASE,
  filterFoods,
  searchFoods,
  type FoodItem,
} from "@/lib/food-database";
import {
  rankByPreference,
  usePreferences,
  type DietFilter,
} from "@/lib/use-preferences";
import { DietFilterChips } from "@/components/food/diet-filter-chips";
import { PreferenceToggle } from "@/components/food/preference-toggle";

/** DietFilter -> food-database filter id. "vegan" maps to "vegan-friendly". */
const DIET_TO_FOOD_FILTER: Record<
  DietFilter,
  "high-protein" | "low-carb" | "low-fat" | "vegan-friendly"
> = {
  "high-protein": "high-protein",
  "low-carb": "low-carb",
  "low-fat": "low-fat",
  vegan: "vegan-friendly",
};

type PreferenceFilter = "all" | "favorites" | "dislikes" | "recent";

const PREFERENCE_FILTERS: { id: PreferenceFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "favorites", label: "Favorites" },
  { id: "dislikes", label: "Dislikes" },
  { id: "recent", label: "Recently used" },
];

/**
 * Ranked autocomplete over the real food database. Fires searchFoods once the
 * query reaches 2 chars, intersects active diet filters, and floats
 * liked/sinks disliked items via rankByPreference. Each result is tappable.
 */
export function FoodSearch({
  selectedId,
  onSelect,
  recentFoodIds = [],
  recentlyAddedId,
}: {
  selectedId: string | null;
  onSelect: (food: FoodItem) => void;
  recentFoodIds?: string[];
  recentlyAddedId?: string | null;
}) {
  const { likes, dislikes } = usePreferences();
  const [query, setQuery] = useState("");
  const [diets, setDiets] = useState<DietFilter[]>([]);
  const [preferenceFilter, setPreferenceFilter] = useState<PreferenceFilter>("all");

  const toggleDiet = (id: DietFilter) =>
    setDiets((current) =>
      current.includes(id) ? current.filter((d) => d !== id) : [...current, id]
    );

  const results = useMemo(() => {
    const trimmed = query.trim();
    let items =
      trimmed.length >= 2 ? searchFoods(trimmed, 60) : FOOD_DATABASE.slice(0, 36);
    for (const diet of diets) {
      items = filterFoods(DIET_TO_FOOD_FILTER[diet], items);
    }
    if (preferenceFilter === "favorites") {
      items = items.filter((item) => likes.includes(item.id));
    }
    if (preferenceFilter === "dislikes") {
      items = items.filter((item) => dislikes.includes(item.id));
    }
    if (preferenceFilter === "recent") {
      items = items.filter((item) => recentFoodIds.includes(item.id));
    }
    return rankByPreference(items, (f) => f.id, { likes, dislikes });
  }, [query, diets, likes, dislikes, preferenceFilter, recentFoodIds]);

  const tooShort = query.trim().length > 0 && query.trim().length < 2;
  const activeFilterCount = diets.length + (preferenceFilter === "all" ? 0 : 1);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-ink-muted"
          strokeWidth={2}
        />
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search 1,000+ foods by name"
          aria-label="Search 1,000+ foods by name"
          className={cn(
            "h-12 w-full min-w-0 rounded-full bg-surface pl-11 text-base text-ink ring-1 ring-inset ring-hairline-strong transition-shadow placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500",
            // Reserve the trailing gutter only when the clear control is there,
            // so short queries never sit under a floating button.
            query ? "pr-14" : "pr-4"
          )}
          autoFocus
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="fw-press absolute right-0.5 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:bg-page hover:text-ink"
          >
            <X className="size-4" strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      </div>

      <DietFilterChips active={diets} onToggle={toggleDiet} />

      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter foods by your preferences"
      >
        {PREFERENCE_FILTERS.map((filter) => (
          <Chip
            key={filter.id}
            kind="filter"
            selected={preferenceFilter === filter.id}
            onClick={() => setPreferenceFilter(filter.id)}
          >
            {filter.label}
          </Chip>
        ))}
      </div>

      {query.trim().length === 0 && (
        <p className="text-sm leading-normal text-ink-muted">
          Showing common foods first. Type to narrow the list.
        </p>
      )}

      {!tooShort && results.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="type-eyebrow text-primary-700">
            {results.length} {results.length === 1 ? "match" : "matches"}
          </p>
          {activeFilterCount > 0 && (
            <Badge variant="info" size="sm" dot>
              {activeFilterCount} filter
              {activeFilterCount === 1 ? "" : "s"} on
            </Badge>
          )}
        </div>
      )}

      {/* Results come from a synchronous useMemo over an in-memory array, so
          there is no pending state to render — the list re-ranks in the same
          commit as the keystroke and never blanks. */}
      {tooShort ? (
        <SearchState
          title="Keep going."
          body="Type at least two characters to see ranked matches."
        />
      ) : results.length === 0 ? (
        <EmptyState
          size="inline"
          icon={SearchX}
          title="No matches yet."
          description={
            diets.length > 0
              ? "Try removing a diet filter or a different search term."
              : "Try a different search term, or add your own meal below."
          }
        />
      ) : (
        <ListCard
          role="list"
          aria-label="Food search results"
          className={cn(
            "overflow-y-auto overscroll-contain",
            // With a selection active the list shrinks so the portion card
            // below stays in view instead of a long spatial jump (audit L2).
            selectedId ? "max-h-56" : "max-h-[34rem]"
          )}
        >
          {results.map((food) => {
            const isSelected = selectedId === food.id;
            const justAdded = recentlyAddedId === food.id;
            return (
              <div
                role="listitem"
                key={food.id}
                className={cn(
                  "grid min-w-0 items-center gap-x-2 gap-y-1 py-2 pl-4 pr-2 transition-colors md:grid-cols-[minmax(0,1fr)_auto]",
                  isSelected ? "bg-mint-block" : "hover:bg-page"
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(food)}
                  className="flex min-h-11 min-w-0 flex-col justify-center rounded-inner py-1 text-left"
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 truncate text-[15px] font-semibold leading-snug text-ink">
                      {food.name}
                    </span>
                    {isSelected ? (
                      <Badge variant="success" size="sm" className="shrink-0">
                        Selected
                      </Badge>
                    ) : justAdded ? (
                      <Badge variant="default" size="sm" className="shrink-0" dot>
                        Just logged
                      </Badge>
                    ) : null}
                  </span>
                  <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-muted">
                    <span className="min-w-0 truncate">{food.categoryLabel}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="whitespace-nowrap">
                      {food.per100.kcal} kcal
                      /100
                      {food.servingUnit}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="whitespace-nowrap">
                      {food.per100.protein}g
                      protein
                    </span>
                  </span>
                </button>
                <div className="flex items-center justify-between gap-2 md:justify-end">
                  <PreferenceToggle id={food.id} size="sm" />
                  <button
                    type="button"
                    onClick={() => onSelect(food)}
                    aria-label={`Choose ${food.name}`}
                    className={cn(
                      "fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors",
                      isSelected
                        ? "bg-primary-700 text-white"
                        : "bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
                    )}
                  >
                    {isSelected ? (
                      <Check className="size-[18px]" strokeWidth={2.6} />
                    ) : (
                      <Plus className="size-[18px]" strokeWidth={2.6} />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </ListCard>
      )}
    </div>
  );
}

function SearchState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center">
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm leading-normal text-ink-muted">{body}</p>
    </div>
  );
}
