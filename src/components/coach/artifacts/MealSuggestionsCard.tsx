"use client";

import { Plus, Utensils } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactCardProps } from "./contract";

type Suggestion = {
  foodId: string;
  name: string;
  portion: number;
  slot: string;
  macros: { kcal: number; protein: number; carbs: number; fat: number };
  why: string;
};

type MealSuggestionsArtifact = {
  id: string;
  type: "meal_suggestions";
  suggestions: Suggestion[];
};

const grams = (n: number) => `${Math.round(n * 10) / 10}g`;

export function MealSuggestionsCard({
  artifact,
  onAction,
}: ArtifactCardProps<MealSuggestionsArtifact>) {
  const suggestions = artifact.suggestions ?? [];

  return (
    <Card padding="sm" className="min-w-0 max-w-full">
      <p className="type-eyebrow text-primary-700">Coach picks</p>
      <h3 className="type-card-title mt-1 text-ink">Suggestions</h3>
      {suggestions.length > 0 && (
        <p className="mt-1 text-sm leading-normal text-ink-muted">
          {`${suggestions.length} option${suggestions.length === 1 ? "" : "s"} that fit what's left today`}
        </p>
      )}

      {suggestions.length === 0 ? (
        <EmptyState
          size="inline"
          icon={Utensils}
          title="Nothing to suggest"
          description="No foods fit the remaining budget."
        />
      ) : (
        <ul className="mt-2 divide-y divide-hairline-soft">
          {suggestions.map((s) => (
            <li key={s.foodId} className="py-3 last:pb-0">
              <div className="fw-artifact-mobile-stack flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-snug text-ink">{s.name}</p>
                  <p className="mt-1">
                    <Badge variant="neutral" size="sm" className="capitalize">
                      {s.slot}
                    </Badge>
                  </p>
                </div>
                {/* Secondary, not primary: a list of N equally-weighted options
                    has no single primary action. */}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`Log ${s.name} to ${s.slot}`}
                  onClick={() =>
                    onAction({
                      kind: "invoke_tool",
                      name: "log_meal",
                      input: {
                        food_id: s.foodId,
                        portion: s.portion,
                        meal_slot: s.slot,
                      },
                    })
                  }
                  className="shrink-0"
                >
                  <Plus className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                  Log it
                </Button>
              </div>

              {/* Macro tags wrap rather than truncate: clipped numbers are not acceptable. */}
              <div className="mt-2 flex flex-wrap gap-1">
                <Badge variant="default" size="sm">{`kcal ${Math.round(s.macros.kcal)}`}</Badge>
                <Badge variant="info" size="sm">{`P ${grams(s.macros.protein)}`}</Badge>
                <Badge variant="warning" size="sm">{`C ${grams(s.macros.carbs)}`}</Badge>
                <Badge variant="error" size="sm">{`F ${grams(s.macros.fat)}`}</Badge>
              </div>

              {s.why && <p className="mt-2 text-sm leading-normal text-ink-muted">{s.why}</p>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
