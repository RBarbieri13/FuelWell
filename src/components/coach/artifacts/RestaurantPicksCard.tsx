"use client";

import { useState } from "react";
import { ChevronDown, Plus, Store } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardPill, CoachCard, MacroTags } from "./card-family";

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

/** "Chicken Burrito Bowl (chicken, white rice, ...)" reads as a name and a short detail line. */
function splitName(name: string) {
  const match = /^(.*?)\s*\((.*)\)\s*$/.exec(name);
  const title = (match?.[1] ?? name).trim();
  const sentence = title.charAt(0) + title.slice(1).toLowerCase();
  if (!match) return { title: sentence, detail: null };
  const parts = match[2].split(",").map((part) => part.trim()).filter(Boolean);
  const head = title.toLowerCase();
  const rest = parts.filter((part) => !head.includes(part.toLowerCase()));
  const detail = rest.join(", ");
  return { title: sentence, detail: detail ? detail.charAt(0).toUpperCase() + detail.slice(1) : null };
}

export function RestaurantPicksCard({ artifact, onAction }: ArtifactCardProps<RestaurantPicksArtifact>) {
  const [slot, setSlot] = useState<Slot>("dinner");
  const picks = artifact.picks ?? [];
  const count = picks.length === 1 ? "One pick" : picks.length === 2 ? "Two picks" : `${picks.length} picks`;

  return (
    <CoachCard
      icon={Store}
      eyebrow={artifact.restaurant ? `Eating out · ${artifact.restaurant}` : "Eating out"}
      title={picks.length > 0 ? `${count} that fit` : "No picks found"}
      label="Restaurant picks"
      bodyClassName="pt-1"
      actions={
        picks.length > 0 ? (
          <label className="flex items-center gap-2.5 text-[13px] text-ink-muted">
            Logs to
            <span className="relative inline-flex">
              <select
                aria-label="Meal slot"
                value={slot}
                onChange={(event) => setSlot(event.target.value as Slot)}
                className="fw-press min-h-10 appearance-none rounded-full bg-surface pr-9 pl-4 text-sm font-bold text-ink capitalize ring-1 ring-inset ring-hairline-strong focus-visible:outline-none! focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                {SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted" strokeWidth={2} />
            </span>
          </label>
        ) : undefined
      }
    >
      {picks.length === 0 ? (
        <EmptyState
          size="inline"
          icon={Store}
          title="No picks found for this spot"
          description="Name a different restaurant and the coach will look again."
        />
      ) : (
        <ul className="divide-y divide-hairline-soft">
          {picks.map((pick) => {
            const { title, detail } = splitName(pick.name);
            return (
              <li key={pick.foodId} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold leading-snug text-ink">{title}</p>
                    {(detail || pick.portion) && (
                      <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{[detail, pick.portion].filter(Boolean).join(" · ")}</p>
                    )}
                    <MacroTags className="mt-1.5" macros={pick.macros} />
                  </div>
                  <CardPill
                    aria-label={`Log ${pick.name} as ${slot}`}
                    onClick={() =>
                      // Restaurant items carry per-serving published macros, not the per-100g food
                      // database, so they log as a custom meal with their exact macros.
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
                  >
                    <Plus className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                    Log
                  </CardPill>
                </div>
                {pick.why && <p className="mt-1.5 text-[13px] leading-normal text-ink-muted">{pick.why}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </CoachCard>
  );
}
