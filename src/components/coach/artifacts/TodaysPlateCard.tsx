"use client";

import { UtensilsCrossed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { SEMANTIC_TONES, toneStyles } from "@/lib/design/tones";
import type { ArtifactCardProps } from "./contract";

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

const grams = (n: number) => `${Math.round(n * 10) / 10}g`;

const SPLIT: Array<{ key: "protein" | "carbs" | "fat"; label: string; color: string }> = [
  { key: "protein", label: "Protein", color: toneStyles[SEMANTIC_TONES.protein].meter },
  { key: "carbs", label: "Carbs", color: toneStyles[SEMANTIC_TONES.carbs].meter },
  { key: "fat", label: "Fat", color: toneStyles[SEMANTIC_TONES.fat].meter },
];

const CALORIE_FILL = toneStyles[SEMANTIC_TONES.calories].meter;

export function TodaysPlateCard({
  artifact,
  onAction,
}: ArtifactCardProps<TodaysPlateArtifact>) {
  const meals = artifact.meals ?? [];
  const totals = artifact.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const targets = artifact.targets ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };

  const gramTotal = totals.protein + totals.carbs + totals.fat;
  const splitShares = SPLIT.map((part) => ({
    ...part,
    grams: totals[part.key],
    percent: gramTotal > 0 ? Math.round((totals[part.key] / gramTotal) * 100) : 0,
  }));

  return (
    <Card padding="sm" className="max-w-full">
      <div className="flex items-start justify-between gap-3">
        <h3 className="type-card-title min-w-0 text-ink">Today&apos;s plate</h3>
        {meals.length > 0 && (
          <Badge variant="neutral" size="sm" className="mt-0.5 shrink-0">
            {`${meals.length} logged`}
          </Badge>
        )}
      </div>

      {meals.length === 0 ? (
        <EmptyState
          size="inline"
          icon={UtensilsCrossed}
          title="Nothing logged yet today."
          description="Log a meal and it lands here with its macros."
          className="mt-3"
        />
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {meals.map((meal) => {
            const share =
              totals.calories > 0
                ? Math.round((meal.macros.calories / totals.calories) * 100)
                : null;
            return (
              <li key={meal.id} className="min-w-0">
                <button
                  type="button"
                  aria-label={`Tell me about my ${meal.slot}: ${meal.name}`}
                  onClick={() =>
                    onAction({
                      kind: "send_message",
                      text: `Tell me about my ${meal.slot}`,
                    })
                  }
                  className="fw-press flex min-h-11 w-full min-w-0 flex-col items-start rounded-inner bg-page px-3.5 py-3 text-left transition-colors hover:bg-mint-block"
                >
                  <span className="type-eyebrow tracking-[0.14em] text-primary-700">
                    {meal.slot}
                  </span>
                  <span className="mt-1.5 w-full truncate text-[15px] font-semibold leading-snug text-ink">
                    {meal.name}
                  </span>
                  <span className="mt-0.5 w-full truncate text-xs text-ink-muted">
                    {`${Math.round(meal.macros.calories)} kcal · ${grams(meal.macros.protein)} P`}
                  </span>
                  {share !== null && (
                    /* Each meal against the day's total — a kcal figure alone
                       does not say whether it was a snack or the main event. */
                    <span className="mt-2 flex w-full items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-track"
                      >
                        <span
                          className="block h-full rounded-full"
                          style={{ width: `${Math.min(share, 100)}%`, backgroundColor: CALORIE_FILL }}
                        />
                      </span>
                      <span className="shrink-0 text-xs text-ink-muted">
                        {`${share}% of day`}
                      </span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {gramTotal > 0 && (
        <div className="mt-4">
          <p className="type-eyebrow tracking-[0.14em] text-primary-700">
            Macro split by grams
          </p>
          <div
            className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-track"
            role="img"
            aria-label={`Macro split by grams: ${splitShares
              .map((part) => `${part.label} ${part.percent} percent, ${Math.round(part.grams)} grams`)
              .join("; ")}`}
          >
            {splitShares.map((part) => (
              <span
                key={part.key}
                className="h-full rounded-full transition-[width] duration-600 ease-out-soft"
                style={{ width: `${part.percent}%`, backgroundColor: part.color }}
              />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            {splitShares.map((part) => (
              <li
                key={part.key}
                className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-ink-muted"
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: part.color }}
                />
                <span className="truncate">
                  {`${part.label} ${part.percent}%`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 space-y-3 border-t border-hairline-soft pt-4">
        <BudgetBar
          label="Calories"
          unit=" kcal"
          current={totals.calories}
          target={targets.calories}
          color={toneStyles[SEMANTIC_TONES.calories].meter}
        />
        <BudgetBar
          label="Protein"
          unit="g"
          current={totals.protein}
          target={targets.protein}
          color={toneStyles[SEMANTIC_TONES.protein].meter}
        />
        <BudgetBar
          label="Carbs"
          unit="g"
          current={totals.carbs}
          target={targets.carbs}
          color={toneStyles[SEMANTIC_TONES.carbs].meter}
        />
        <BudgetBar
          label="Fat"
          unit="g"
          current={totals.fat}
          target={targets.fat}
          color={toneStyles[SEMANTIC_TONES.fat].meter}
        />
      </div>
    </Card>
  );
}

function BudgetBar({
  label,
  unit,
  current,
  target,
  color,
}: {
  label: string;
  unit: string;
  current: number;
  target: number;
  color: string;
}) {
  const fmt = (n: number) =>
    unit === "g" ? `${Math.round(n * 10) / 10}` : `${Math.round(n)}`;
  const over = target > 0 && current > target;
  const pct = target > 0 ? Math.round((current / target) * 100) : null;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="min-w-0 truncate font-bold text-ink">{label}</span>
        <span className="flex shrink-0 items-baseline gap-2">
          <span className={over ? "font-bold text-accent-700" : "text-ink-muted"}>
            <span className={over ? undefined : "font-bold text-ink"}>{fmt(current)}</span>
            {` / ${fmt(target)}${unit}`}
          </span>
          {/* Fixed-width percentage column so all four rows share one axis. */}
          <span
            className={
              over
                ? "w-10 text-right font-bold text-accent-700"
                : "w-10 text-right text-ink-muted"
            }
          >
            {pct === null ? "—" : `${pct}%`}
          </span>
        </span>
      </div>
      <ProgressMeter
        className="mt-1.5"
        size="sm"
        value={current}
        target={target}
        color={color}
        label={`${label}: ${fmt(current)}${unit} of ${fmt(target)}${unit}${over ? ", over target" : ""}`}
      />
    </div>
  );
}
