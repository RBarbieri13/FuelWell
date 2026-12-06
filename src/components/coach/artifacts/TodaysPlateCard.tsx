"use client";

import { UtensilsCrossed } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactCardProps } from "./contract";
import { CardPageLink, CardPill, CoachCard, MACRO_COLOR } from "./card-family";

type PlateMeal = {
  id: string;
  slot: string;
  name: string;
  macros: { calories: number; protein: number; carbs: number; fat: number };
};

type TodaysPlateArtifact = {
  id: string;
  type: "todays_plate";
  meals: PlateMeal[];
  totals: { calories: number; protein: number; carbs: number; fat: number };
  targets: { calories: number; protein: number; carbs: number; fat: number };
};

const SPLIT = ["protein", "carbs", "fat"] as const;

export function TodaysPlateCard({ artifact, onAction }: ArtifactCardProps<TodaysPlateArtifact>) {
  const meals = artifact.meals ?? [];
  const totals = artifact.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const targets = artifact.targets ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const dayShare = targets.calories > 0 ? Math.round((totals.calories / targets.calories) * 100) : null;
  const title =
    meals.length === 0
      ? "Nothing logged yet"
      : `${meals.length} ${meals.length === 1 ? "meal" : "meals"}, ${Math.round(totals.calories).toLocaleString()} kcal`;

  return (
    <CoachCard
      icon={UtensilsCrossed}
      eyebrow="Today's plate"
      aside={dayShare !== null && meals.length > 0 ? `${dayShare}% of day` : undefined}
      title={title}
      label="Today's plate"
      bodyClassName="pt-1"
      actions={
        <>
          <CardPill onClick={() => onAction({ kind: "send_message", text: "Plan my next meal" })}>Plan next meal</CardPill>
          <CardPageLink href="/app/log">Open Log</CardPageLink>
        </>
      }
    >
      {meals.length === 0 ? (
        <EmptyState
          size="inline"
          icon={UtensilsCrossed}
          title="Nothing logged yet today."
          description="Log a meal and it lands here with its macros."
        />
      ) : (
        <ul className="divide-y divide-hairline-soft">
          {meals.map((meal) => {
            const grams = SPLIT.reduce((sum, key) => sum + Math.max(0, meal.macros[key]), 0);
            return (
              <li key={meal.id} className="min-w-0">
                <button
                  type="button"
                  aria-label={`Tell me about my ${meal.slot}: ${meal.name}`}
                  onClick={() => onAction({ kind: "send_message", text: `Tell me about my ${meal.slot}` })}
                  className="fw-press flex min-h-11 w-full min-w-0 items-start gap-3 py-2.5 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="type-eyebrow block text-primary-700">{meal.slot}</span>
                    <span className="mt-0.5 block truncate text-[15px] font-bold leading-snug text-ink">{meal.name}</span>
                    {grams > 0 && (
                      <span aria-hidden="true" className="mt-1.5 flex h-1 w-28 gap-0.5">
                        {SPLIT.map((key) => (
                          <span
                            key={key}
                            className="h-full rounded-full"
                            style={{ flexGrow: Math.max(0, meal.macros[key]) / grams, backgroundColor: MACRO_COLOR[key] }}
                          />
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="type-figure shrink-0 text-[22px] leading-none text-ink">
                    {Math.round(meal.macros.calories).toLocaleString()}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </CoachCard>
  );
}
