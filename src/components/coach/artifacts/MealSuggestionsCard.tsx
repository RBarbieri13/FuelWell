"use client";

import { ChefHat, Plus, Utensils } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactCardProps } from "./contract";
import { CardPageLink, CardPill, CoachCard, MacroTags } from "./card-family";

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

export function MealSuggestionsCard({
  artifact,
  onAction,
}: ArtifactCardProps<MealSuggestionsArtifact>) {
  const suggestions = artifact.suggestions ?? [];
  const slots = new Set(suggestions.map((s) => s.slot));
  const slot = slots.size === 1 ? [...slots][0] : null;
  const noun = slot && slot !== "snack" ? `${slot}s` : slot === "snack" ? "snacks" : "options";
  const count = suggestions.length === 1 ? "One" : suggestions.length === 2 ? "Two" : suggestions.length === 3 ? "Three" : `${suggestions.length}`;

  return (
    <CoachCard
      icon={ChefHat}
      eyebrow="Meal ideas"
      title={suggestions.length > 0 ? `${count} ${suggestions.length === 1 ? noun.replace(/s$/, "") : noun} that fit` : "Nothing to suggest"}
      label="Meal ideas"
      bodyClassName="pt-1"
      actions={
        <>
          <CardPill onClick={() => onAction({ kind: "send_message", text: "Show me more meal ideas that fit what is left" })}>More ideas</CardPill>
          <CardPageLink href="/app/recipes">Recipes</CardPageLink>
        </>
      }
    >
      {suggestions.length === 0 ? (
        <EmptyState size="inline" icon={Utensils} title="Nothing to suggest" description="No foods fit the remaining budget." />
      ) : (
        <ul className="divide-y divide-hairline-soft">
          {suggestions.map((s) => (
            <li key={s.foodId} className="py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{s.name}</p>
                  <MacroTags
                    className="mt-1.5"
                    macros={{ calories: s.macros.kcal, protein: s.macros.protein, carbs: s.macros.carbs, fat: s.macros.fat }}
                  />
                </div>
                <CardPill
                  aria-label={`Log ${s.name} to ${s.slot}`}
                  onClick={() =>
                    onAction({
                      kind: "invoke_tool",
                      name: "log_meal",
                      input: { food_id: s.foodId, portion: s.portion, meal_slot: s.slot },
                    })
                  }
                >
                  <Plus className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                  Log
                </CardPill>
              </div>
              {s.why && <p className="mt-1.5 text-[13px] leading-normal text-ink-muted">{s.why}</p>}
            </li>
          ))}
        </ul>
      )}
    </CoachCard>
  );
}
