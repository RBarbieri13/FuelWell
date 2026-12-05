"use client";

import { useState } from "react";
import { Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Chip } from "@/components/ui/chip";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type RestaurantPick = {
  foodId: string;
  name: string;
  macros: { calories: number; protein: number; carbs: number; fat: number };
  why: string;
  portion: string;
};

type RestaurantPicksArtifact = ArtifactSpec & {
  restaurant: string | null;
  picks: RestaurantPick[];
};

const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
type Slot = (typeof SLOTS)[number];

const round1 = (n: number) => Math.round(n * 10) / 10;

export function RestaurantPicksCard({ artifact, onAction }: ArtifactCardProps<RestaurantPicksArtifact>) {
  const [slot, setSlot] = useState<Slot>("dinner");
  const picks = artifact.picks ?? [];

  return (
    <Card padding="sm" className="min-w-0 max-w-full">
      <div className="type-eyebrow tracking-[0.14em] text-primary-700">Eating out</div>
      <h3 className="type-card-title mt-1.5 text-ink">
        {artifact.restaurant ? `Picks at ${artifact.restaurant}` : "Restaurant picks"}
      </h3>
      {picks.length > 0 && (
        <p className="mt-1 text-sm leading-normal text-ink-muted">
          {`${picks.length} option${picks.length === 1 ? "" : "s"} · macros for the portion shown`}
        </p>
      )}

      {picks.length === 0 ? (
        <EmptyState
          size="inline"
          icon={Store}
          title="No picks found for this spot"
          description="Name a different restaurant and the coach will look again."
          className="mt-3"
        />
      ) : (
        <>
          {/* The slot picker had no visible label — sighted users saw four
              pills with no stated effect. The eyebrow states what they set. */}
          <div className="mt-4" role="group" aria-label="Meal slot">
            <p aria-hidden="true" className="type-eyebrow tracking-[0.14em] text-primary-700">
              Log to
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SLOTS.map((s) => (
                <Chip
                  key={s}
                  kind="choice"
                  aria-label={`Use ${s} slot`}
                  selected={slot === s}
                  onClick={() => setSlot(s)}
                  className="px-3.5 capitalize"
                >
                  {s}
                </Chip>
              ))}
            </div>
          </div>

          <ul className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
            {picks.map((pick) => (
              <li key={pick.foodId} className="px-3.5 py-3">
                <div className="fw-artifact-mobile-stack flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold leading-snug text-ink">{pick.name}</p>
                    {pick.portion && (
                      <p className="mt-1">
                        <Badge variant="neutral" size="sm">
                          {pick.portion}
                        </Badge>
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    aria-label={`Log ${pick.name} as ${slot}`}
                    onClick={() =>
                      // Restaurant items live in the restaurant DB (per-serving
                      // published macros), not the per-100g food DB — log them
                      // as a custom meal with their exact macros.
                      onAction({
                        kind: "invoke_tool",
                        name: "log_custom_meal",
                        input: {
                          name: pick.name,
                          kcal: pick.macros.calories,
                          protein: pick.macros.protein,
                          carbs: pick.macros.carbs,
                          fat: pick.macros.fat,
                          meal_slot: slot,
                        },
                      })
                    }
                    className="shrink-0"
                  >
                    Log it
                  </Button>
                </div>

                <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
                  <span className="type-figure text-[20px] text-ink">
                    {Math.round(pick.macros.calories)}
                  </span>
                  <span className="text-[13px] text-ink-muted">
                    {`kcal · ${round1(pick.macros.protein)}g P · ${round1(pick.macros.carbs)}g C · ${round1(pick.macros.fat)}g F`}
                  </span>
                </p>

                {pick.why && (
                  <p className="mt-1.5 text-sm leading-normal text-ink-muted">{pick.why}</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
