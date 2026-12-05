"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Tag } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import { swapOptions, type PlanMacros, type SwapChoice } from "@/lib/meal-plan-logic";
import type { PlanDay, PlanSlot } from "@/lib/meal-plan-types";
import type { Recipe } from "@/lib/recipes-data";
import { planPickHref } from "@/lib/plan-pick";
import { mealPlate } from "./plan-bits";

const USE_LABEL: Record<SwapChoice["rank"], string> = {
  "Best fit": "Use best fit",
  "Closest calories": "Use closest calories",
  Quicker: "Use quicker",
};

/**
 * Swap or fill one slot from three ranked choices (PLN-02, PLN-06 Other
 * ideas). Nothing changes until the person picks; the page applies it and
 * offers Undo.
 */
export function SwapSheet({
  day,
  slot,
  mode,
  targets,
  onOpenChange,
  onUse,
}: {
  day: PlanDay;
  slot: PlanSlot;
  mode: "swap" | "fill";
  targets: PlanMacros;
  onOpenChange: (open: boolean) => void;
  onUse: (recipe: Recipe) => Promise<boolean>;
}) {
  const [options] = useState(() => swapOptions(day, slot, targets));
  const [picked, setPicked] = useState(0);
  const [saving, setSaving] = useState(false);
  const current = day.meals.find((meal) => meal.slot === slot);
  const choice = options.choices[picked];
  const slotWord = slot.toLowerCase();

  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      eyebrow={`${mode === "swap" ? "Swap" : "Fill"} ${day.label} ${slotWord}`}
      title={mode === "swap" ? current?.title ?? slot : `${day.label} ${slotWord} is open`}
      description={`Day has ${options.left.calories.toLocaleString()} kcal and ${options.left.protein}g protein left for ${slotWord}.`}
      closeLabel={`Close ${mode === "swap" ? "Swap" : "Fill"} ${day.label} ${slotWord}`}
      foot={
        <>
          <Link
            href={planPickHref({ iso: day.iso, slot })}
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "min-w-0 flex-1 px-4")}
          >
            <Search aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
            <span className="truncate">
              Search<span className="max-[359px]:hidden"> recipes</span>
            </span>
          </Link>
          <Button
            size="lg"
            className="min-w-0 flex-1 px-4"
            disabled={!choice || saving}
            loading={saving}
            onClick={async () => {
              if (!choice) return;
              setSaving(true);
              const ok = await onUse(choice.recipe);
              setSaving(false);
              if (ok) onOpenChange(false);
            }}
          >
            <span className="truncate">{choice ? USE_LABEL[choice.rank] : "No other recipes"}</span>
          </Button>
        </>
      }
    >
      {options.choices.length === 0 ? (
        <p className="text-sm text-ink-muted">No other {slotWord} recipes fit this day. Search the recipe library instead.</p>
      ) : (
        <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={`Choices for ${day.label} ${slotWord}`}>
          {options.choices.map((option, index) => {
            const selected = index === picked;
            const { recipe } = option;
            return (
              <button
                key={recipe.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setPicked(index)}
                className={cn(
                  "fw-press flex min-w-0 items-center gap-3 rounded-card border bg-surface p-3 text-left transition-colors",
                  selected ? "border-primary-500 ring-1 ring-primary-500" : "border-hairline hover:border-primary-200",
                )}
              >
                <span className="relative size-[76px] shrink-0 overflow-hidden rounded-inner bg-page">
                  {mealPlate({ title: recipe.title, slot })}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold tracking-[.1em] text-primary-700 uppercase">{option.rank}</span>
                  <span className="mt-0.5 block font-heading text-[17px] leading-[1.2] font-medium break-words text-ink">{recipe.title}</span>
                  <span className="mt-1.5 flex flex-wrap gap-[5px]">
                    <Tag variant="default">{recipe.perServing.calories.toLocaleString()} kcal</Tag>
                    <Tag variant="info">{recipe.perServing.protein}g P</Tag>
                    <Tag variant="warning">{recipe.perServing.carbs}g C</Tag>
                    <Tag variant="error">{recipe.perServing.fat}g F</Tag>
                  </span>
                  <span className="mt-1.5 block text-xs font-bold text-primary-700">{option.note}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
