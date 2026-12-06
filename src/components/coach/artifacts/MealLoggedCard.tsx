"use client";

import { Check, UtensilsCrossed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import type { MealGoalImpact } from "@/lib/goal-context";
import type { ArtifactCardProps } from "./contract";
import { CoachCard, CoachReceipt, MacroTags, UndoPill } from "./card-family";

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
  canUndo?: boolean;
  undone?: boolean;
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

  if (artifact.undone) {
    return <CoachReceipt label={`Removed: ${meal.name}`} done={false} title="Meal removed" detail={meal.name} struck />;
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
    <CoachCard
      icon={Check}
      eyebrow={`${artifact.updated ? "Saved" : "Logged"} · ${meal.slot}`}
      title={meal.name}
      label={`Meal ${artifact.updated ? "updated" : "logged"}: ${meal.name}`}
      actions={
        <>
          {(artifact.canUndo ?? artifact.undoable) && (
            <UndoPill
              label={`Undo logging ${meal.name}`}
              onUndo={() => onAction({ kind: "undo_card", artifactId: artifact.id })}
            />
          )}
          <p className="ml-auto text-[13px] text-ink-muted">
            <b className={overCalories ? "font-bold text-rose-700" : "font-bold text-ink"}>{caloriesLeft.toLocaleString()}</b> kcal ·{" "}
            <b className={overProtein ? "font-bold text-rose-700" : "font-bold text-ink"}>{grams(proteinLeft)}</b> P {overCalories || overProtein ? "over" : "left"}
          </p>
        </>
      }
    >
      <MacroTags macros={meal.macros} show={["calories", "protein", "carbs", "fat"]} />
      {split.length > 0 && (
        <div
          role="img"
          aria-label={`Energy split: ${split.map((segment) => `${segment.percent}% ${segment.key}`).join(", ")}`}
          className="mt-2.5 flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full"
        >
          {split.map((segment) => (
            <span key={segment.key} className="h-full rounded-full" style={{ flexGrow: segment.percent, backgroundColor: segment.color }} />
          ))}
        </div>
      )}
      {artifact.goalImpact && (
        <div className="mt-3 rounded-inner bg-page px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold leading-snug text-ink">{artifact.goalImpact.headline}</p>
            <Badge variant="neutral" size="sm" className="shrink-0">
              {CONFIDENCE_LABEL[artifact.goalImpact.confidence] ?? artifact.goalImpact.confidence}
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-normal text-ink-muted">
            {artifact.goalImpact.nextAction} {artifact.goalImpact.sourceNote}
          </p>
        </div>
      )}
    </CoachCard>
  );
}
