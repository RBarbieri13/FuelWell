"use client";

import { Check, Undo2, UtensilsCrossed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { MealGoalImpact } from "@/lib/goal-context";
import type { ArtifactCardProps } from "./contract";

type MealLoggedArtifact = {
  id: string;
  type: "meal_logged";
  meal: {
    id: string;
    slot: string;
    name: string;
    macros: { calories: number; protein: number; carbs: number; fat: number };
  };
  remaining: { calories: number; protein: number };
  goalImpact?: MealGoalImpact;
  undoable?: boolean;
  updated?: boolean;
};

const grams = (n: number) => `${Math.round(n * 10) / 10}g`;

const CONFIDENCE_LABEL: Record<string, string> = {
  exact: "Exact match",
  database: "Verified match",
  estimate: "Estimate",
  manual: "Manual entry",
};

/** Energy density used only to draw the split bar — never to restate calories. */
const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 };

export function MealLoggedCard({
  artifact,
  onAction,
}: ArtifactCardProps<MealLoggedArtifact>) {
  const { meal, remaining } = artifact;

  if (!meal) {
    return (
      <div className="max-w-full rounded-card border border-hairline bg-surface p-2 shadow-e2">
        <EmptyState
          size="inline"
          icon={UtensilsCrossed}
          title="No meal data to show"
          description="This message arrived without the meal details attached."
        />
      </div>
    );
  }

  const caloriesLeft = Math.round(remaining?.calories ?? 0);
  const proteinLeft = remaining?.protein ?? 0;
  const overCalories = caloriesLeft < 0;
  const overProtein = proteinLeft < 0;

  const proteinEnergy = Math.max(meal.macros.protein, 0) * KCAL_PER_GRAM.protein;
  const carbEnergy = Math.max(meal.macros.carbs, 0) * KCAL_PER_GRAM.carbs;
  const fatEnergy = Math.max(meal.macros.fat, 0) * KCAL_PER_GRAM.fat;
  const macroEnergy = proteinEnergy + carbEnergy + fatEnergy;
  const split =
    macroEnergy > 0
      ? [
          {
            key: "protein",
            percent: Math.round((proteinEnergy / macroEnergy) * 100),
            color: "var(--color-macro-protein)",
          },
          {
            key: "carbs",
            percent: Math.round((carbEnergy / macroEnergy) * 100),
            color: "var(--color-macro-carbs)",
          },
          {
            key: "fat",
            percent: Math.round((fatEnergy / macroEnergy) * 100),
            color: "var(--color-macro-fat)",
          },
        ].filter((segment) => segment.percent > 0)
      : [];

  return (
    <div
      role="group"
      aria-label={`Meal logged: ${meal.name}`}
      data-own-edge
      className="max-w-full rounded-card border border-mint-line bg-mint-block px-3.5 py-3"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug text-ink">Meal logged</p>
          <p className="mt-0.5 text-xs text-neutral-600 [overflow-wrap:anywhere]">{meal.name}</p>
        </div>
        {artifact.undoable && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Undo logging ${meal.name}`}
            onClick={() =>
              onAction({ kind: "invoke_tool", name: "undo_last_action", input: {} })
            }
            className="relative min-h-8 px-3 py-0 text-xs md:min-h-8 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] shrink-0"
          >
            <Undo2 className="size-3.5" strokeWidth={2.4} />
            Undo
          </Button>
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5 pl-10">
        {artifact.updated && (
          <Badge variant="success" size="sm" className="bg-surface">
            Updated
          </Badge>
        )}
        <Badge variant="neutral" size="sm" className="bg-surface capitalize">
          {meal.slot}
        </Badge>
      </div>

      <ul className="mt-3 grid grid-cols-2 gap-1.5 min-[380px]:grid-cols-4">
        <Macro label="kcal" value={`${Math.round(meal.macros.calories)}`} emphasis />
        <Macro label="Protein" value={grams(meal.macros.protein)} tint="var(--color-macro-protein)" />
        <Macro label="Carbs" value={grams(meal.macros.carbs)} tint="var(--color-macro-carbs)" />
        <Macro label="Fat" value={grams(meal.macros.fat)} tint="var(--color-macro-fat)" />
      </ul>

      {split.length > 0 && (
        <div
          role="img"
          aria-label={`Energy split: ${split
            .map((segment) => `${segment.percent}% ${segment.key}`)
            .join(", ")}`}
          className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-track"
        >
          {split.map((segment) => (
            <span
              key={segment.key}
              className="h-full rounded-full transition-[flex-grow] duration-600 ease-out-soft"
              style={{ flexGrow: segment.percent, backgroundColor: segment.color }}
            />
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-mint-line pt-3">
        <div className="text-xs font-semibold text-neutral-600">Left today</div>
        <span className="flex items-baseline gap-1">
          <span
            className={`type-figure text-[19px] ${overCalories ? "text-accent-700" : "text-ink"}`}
          >
            {caloriesLeft}
          </span>
          <span className="text-xs text-neutral-600">kcal</span>
        </span>
        <span className="flex items-baseline gap-1">
          <span
            className={`type-figure text-[19px] ${overProtein ? "text-accent-700" : "text-ink"}`}
          >
            {grams(proteinLeft)}
          </span>
          <span className="text-xs text-neutral-600">protein</span>
        </span>
        {(overCalories || overProtein) && (
          <Badge variant="error" size="sm" dot className="ml-auto shrink-0">
            Over
          </Badge>
        )}
      </div>

      {artifact.goalImpact && (
        <div className="mt-3 rounded-inner bg-surface px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="type-eyebrow text-primary-700">Goal impact</div>
            <Badge variant="default" size="sm" className="shrink-0">
              {CONFIDENCE_LABEL[artifact.goalImpact.confidence] ??
                artifact.goalImpact.confidence}
            </Badge>
          </div>
          <p className="mt-1.5 text-sm font-semibold leading-normal text-ink">
            {artifact.goalImpact.headline}
          </p>
          <p className="mt-1 text-xs leading-normal text-ink-muted">
            {artifact.goalImpact.nextAction} {artifact.goalImpact.sourceNote}
          </p>
        </div>
      )}

    </div>
  );
}

function Macro({
  label,
  value,
  tint,
  emphasis = false,
}: {
  label: string;
  value: string;
  tint?: string;
  emphasis?: boolean;
}) {
  return (
    <li
      className={`min-w-0 rounded-inner bg-surface px-1 py-2 text-center ${
        emphasis ? "ring-1 ring-inset ring-mint-line" : ""
      }`}
    >
      {/* Rail rather than an inline dot: the tint must not compete with the
          label for horizontal room, or the label clips on a 320px screen. */}
      <span
        aria-hidden="true"
        className="mx-auto mb-1 block h-1 w-4 rounded-full"
        style={{ backgroundColor: tint ?? "transparent" }}
      />
      <p className="type-figure text-[19px] text-ink [overflow-wrap:anywhere]">{value}</p>
      <p className="mt-1 text-xs leading-tight text-ink-muted [overflow-wrap:anywhere]">
        {label}
      </p>
    </li>
  );
}
