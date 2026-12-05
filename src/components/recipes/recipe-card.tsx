"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Tag } from "@/components/ui/badge";
import { SplitBar } from "@/components/ui/split-bar";
import { PreferenceToggle } from "@/components/food/preference-toggle";
import type { Recipe } from "@/lib/recipes-data";

/** "Already planned / logged today" badge data — links to the owning surface. */
export type RecipePlanStatus = { label: string; href: string };

/**
 * Recipe summary card (README 9.4): eyebrow and time, serif title, macro split
 * bar, then the per-serving figure line. The title button's ::after stretches
 * over the whole card so any tap opens the recipe, while the plan link, the
 * like/dislike pair and "Open recipe" sit above that layer as their own
 * controls (nothing interactive is nested inside another control).
 */
export function RecipeCard({
  recipe,
  onOpen,
  planStatus,
  fit,
}: {
  recipe: Recipe;
  onOpen: (recipe: Recipe) => void;
  planStatus?: RecipePlanStatus | null;
  /** Whether one serving fits the calories left today; omit to hide the tag. */
  fit?: "fits" | "over" | null;
}) {
  // Same 4/4/9 derivation the recipe dialog uses, so the card and the detail
  // never disagree. Null when the recipe carries no macro grams at all —
  // an empty axis is worse than no chart.
  const energy = (() => {
    const protein = Math.max(recipe.perServing.protein, 0) * 4;
    const carbs = Math.max(recipe.perServing.carbs, 0) * 4;
    const fat = Math.max(recipe.perServing.fat, 0) * 9;
    const total = protein + carbs + fat;
    if (total <= 0) return null;
    return {
      protein: (protein / total) * 100,
      carbs: (carbs / total) * 100,
      fat: (fat / total) * 100,
    };
  })();

  return (
    <Card padding="none" interactive className="relative flex min-h-full min-w-0 flex-col p-4">
      {/* Drawn as a 32px tag; ::before stretches the tap area to 44px. */}
      {planStatus && (
        <Link
          href={planStatus.href}
          className="relative z-[1] mb-3 inline-flex min-h-8 items-center gap-1.5 self-start rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 transition-colors before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] hover:bg-sky-100"
        >
          <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />
          <span className="min-w-0 break-words">{planStatus.label}</span>
        </Link>
      )}

      <button
        type="button"
        onClick={() => onOpen(recipe)}
        className="block w-full min-w-0 rounded-inner text-left after:absolute after:inset-0 after:rounded-card after:content-['']"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="type-eyebrow min-w-0 truncate text-primary-700">{recipe.meal}</span>
          <span className="shrink-0 text-xs text-ink-muted">{recipe.minutes} min</span>
        </span>
        <h2 className="mt-2 break-words type-card-title text-[21px] text-ink">{recipe.title}</h2>
      </button>

      <button
        type="button"
        onClick={() => onOpen(recipe)}
        aria-label={`Per serving: ${recipe.perServing.calories} calories, ${recipe.perServing.protein} grams protein, ${recipe.perServing.carbs} grams carbs, ${recipe.perServing.fat} grams fat`}
        className="relative z-[1] mt-2.5 block min-h-11 w-full min-w-0 rounded-inner text-left"
      >
        {energy && (
          <SplitBar
            size="md"
            protein={energy.protein}
            carbs={energy.carbs}
            fat={energy.fat}
            label={`Energy split: protein ${Math.round(energy.protein)} percent, carbs ${Math.round(
              energy.carbs
            )} percent, fat ${Math.round(energy.fat)} percent`}
          />
        )}
        <span className="mt-2.5 flex min-w-0 items-center gap-2">
          <span className="type-figure text-[20px] text-ink">
            {recipe.perServing.calories.toLocaleString()}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-ink-muted">
            kcal · {recipe.perServing.protein}g P · {recipe.perServing.carbs}g C ·{" "}
            {recipe.perServing.fat}g F
          </span>
          {fit && (
            <Tag variant={fit === "fits" ? "default" : "warning"} className="shrink-0 whitespace-nowrap">
              {fit === "fits" ? "Fits" : "Over"}
            </Tag>
          )}
        </span>
      </button>

      {recipe.tags.length > 0 && (
        <div className="relative z-[1] mt-3 flex flex-wrap gap-1.5">
          {recipe.tags.slice(0, 4).map((tag) => (
            <Tag key={tag} variant="neutral" className="max-w-full break-words">
              {tag}
            </Tag>
          ))}
        </div>
      )}

      <div className="mt-auto pt-3">
        <div className="relative z-[1] flex items-center justify-between gap-2 border-t border-hairline-soft pt-1.5">
          <button
            type="button"
            onClick={() => onOpen(recipe)}
            className="fw-press -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[13px] font-bold text-primary-700 hover:text-primary-800"
          >
            Open recipe
            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
          </button>
          <PreferenceToggle id={recipe.id} size="sm" />
        </div>
      </div>
    </Card>
  );
}
