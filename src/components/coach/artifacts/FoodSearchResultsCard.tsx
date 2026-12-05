"use client";

import { ChevronRight, SearchX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactCardProps } from "./contract";

type FoodResult = {
  id: string;
  name: string;
  categoryLabel: string;
  per100: { kcal: number; protein: number; carbs: number; fat: number; fiber: number };
  commonServings: { label: string; amount: number }[];
  servingUnit: "g" | "ml";
};

type FoodSearchResultsArtifact = {
  id: string;
  type: "food_search_results";
  query: string;
  foods: FoodResult[];
};

/** Same default-portion rule the suggest_meal tool uses: 2nd preset, else 1st, else 100. */
function defaultPortion(food: FoodResult): number {
  return food.commonServings[1]?.amount ?? food.commonServings[0]?.amount ?? 100;
}

function slotForNow(): string {
  const h = new Date().getHours();
  if (h < 11) return "breakfast";
  if (h < 15) return "lunch";
  if (h < 17) return "snack";
  return "dinner";
}

const grams = (n: number) => `${Math.round(n * 10) / 10}g`;

export function FoodSearchResultsCard({
  artifact,
  onAction,
}: ArtifactCardProps<FoodSearchResultsArtifact>) {
  const foods = artifact.foods ?? [];

  return (
    <Card padding="sm" className="min-w-0 max-w-full">
      <p className="type-eyebrow text-primary-700">Food search</p>
      <h3 className="type-card-title mt-1 text-ink [overflow-wrap:anywhere]">
        {`Results for “${artifact.query}”`}
      </h3>
      {foods.length > 0 && (
        <p className="mt-1 text-sm leading-normal text-ink-muted">
          {`${foods.length} match${foods.length === 1 ? "" : "es"} · tap one to log it`}
        </p>
      )}

      {foods.length === 0 ? (
        <EmptyState
          size="inline"
          icon={SearchX}
          title="No foods found"
          description="Try another name."
        />
      ) : (
        <ul className="mt-2 divide-y divide-hairline-soft">
          {foods.map((food) => {
            const portion = defaultPortion(food);
            return (
              <li key={food.id} className="py-1">
                <button
                  type="button"
                  aria-label={`Log ${food.name}, ${portion} ${food.servingUnit}`}
                  onClick={() =>
                    onAction({
                      kind: "invoke_tool",
                      name: "log_meal",
                      input: {
                        food_id: food.id,
                        portion,
                        meal_slot: slotForNow(),
                      },
                    })
                  }
                  className="fw-press group flex min-h-11 w-full items-center gap-2.5 rounded-inner px-2 py-2.5 text-left transition-colors hover:bg-page"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug text-ink">
                        {food.name}
                      </span>
                      <Badge variant="neutral" size="sm" className="shrink-0">
                        {portion} {food.servingUnit}
                      </Badge>
                    </span>
                    {/* Macro tags wrap rather than truncate: a half-clipped
                        macro is worse than no macro at all. */}
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      <Badge variant="default" size="sm">{`kcal ${Math.round(food.per100.kcal)}`}</Badge>
                      <Badge variant="info" size="sm">{`P ${grams(food.per100.protein)}`}</Badge>
                      <Badge variant="warning" size="sm">{`C ${grams(food.per100.carbs)}`}</Badge>
                      <Badge variant="error" size="sm">{`F ${grams(food.per100.fat)}`}</Badge>
                    </span>
                    {/* Category may be long; the scale the macros are quoted at
                        must survive regardless, so only the category truncates. */}
                    <span className="mt-1.5 flex min-w-0 items-baseline gap-1.5 text-xs text-ink-muted">
                      <span className="min-w-0 truncate">{food.categoryLabel}</span>
                      <span aria-hidden="true" className="shrink-0">
                        ·
                      </span>
                      <span className="shrink-0">
                        per 100{food.servingUnit}
                      </span>
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    strokeWidth={2}
                    className="size-4 shrink-0 text-primary-700"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
