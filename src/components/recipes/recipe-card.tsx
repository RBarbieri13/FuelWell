"use client";

import { Plus } from "lucide-react";
import { MediaCard } from "@/components/patterns/media-card";
import { Plate } from "@/components/patterns/plate";
import { cn } from "@/lib/utils/cn";
import type { MacrosLeft } from "@/lib/recipe-browse";
import type { Recipe } from "@/lib/recipes-data";
import { FitBars, PlanStatusTag, TimeTag, type RecipePlanStatus } from "./recipe-bits";

export type { RecipePlanStatus } from "./recipe-bits";

export const recipePlate = (recipe: Recipe) => (
  <Plate kind="food" subject={recipe.title} hints={{ category: recipe.meal }} />
);

/**
 * Recipe picture card (RCP-02, RCP-06): a drawn plate, serif title, time,
 * kcal and protein, the share of what is left, and one add button.
 * `row` is the phone list; `card` is the desktop grid.
 */
export function RecipeCard({
  recipe,
  onOpen,
  onAdd,
  planStatus,
  left,
  layout = "row",
  selected = false,
  showFit = true,
}: {
  recipe: Recipe;
  onOpen: (recipe: Recipe) => void;
  onAdd?: (recipe: Recipe) => void;
  planStatus?: RecipePlanStatus | null;
  left: MacrosLeft;
  layout?: "row" | "card";
  selected?: boolean;
  showFit?: boolean;
}) {
  const row = layout === "row";
  return (
    <MediaCard
      layout={layout}
      selected={selected}
      onOpen={() => onOpen(recipe)}
      actionOnPlate
      plate={recipePlate(recipe)}
      plateTag={row ? undefined : <TimeTag minutes={recipe.minutes} />}
      eyebrow={planStatus ? <PlanStatusTag status={planStatus} /> : undefined}
      title={
        <>
          <span className="sr-only">Open recipe: </span>
          {recipe.title}
        </>
      }
      className={cn(row && "[&>div:first-child]:w-24")}
      tags={
        <div className="flex w-full min-w-0 flex-col gap-1.5">
          <p className="text-xs leading-[1.35] text-ink-muted">
            {row && (
              <>
                {recipe.minutes} min <span className="text-ink-faint">·</span>{" "}
              </>
            )}
            <b className="font-bold text-ink">{recipe.perServing.calories}</b> kcal{" "}
            <span className="text-ink-faint">·</span> {recipe.perServing.protein}g protein
          </p>
          {showFit && <FitBars recipe={recipe} left={left} />}
        </div>
      }
      action={
        onAdd ? (
          <button
            type="button"
            onClick={() => onAdd(recipe)}
            aria-label={`Log or plan ${recipe.title}`}
            aria-haspopup="dialog"
            className="fw-press relative flex size-9 items-center justify-center rounded-full bg-surface text-primary-700 shadow-e1 ring-1 ring-inset ring-hairline-strong transition-colors after:absolute after:-inset-1 after:content-[''] hover:bg-primary-50"
          >
            <Plus aria-hidden="true" className="size-[18px]" strokeWidth={2.4} />
          </button>
        ) : undefined
      }
    />
  );
}
