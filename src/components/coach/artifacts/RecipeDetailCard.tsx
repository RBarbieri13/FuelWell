"use client";

import { useEffect, useState } from "react";
import { ChefHat, ChevronRight, Clock, ShoppingCart, Users, UtensilsCrossed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SEMANTIC_TONES, toneStyles } from "@/lib/design/tones";
import type { ArtifactCardProps } from "./contract";

type RecipeDetail = {
  id: string;
  title: string;
  meal: string;
  minutes: number;
  servings: number;
  perServing: { calories: number; protein: number; carbs: number; fat: number; fiber: number };
  ingredients: { item: string; amount: string }[];
  steps: string[];
  tags: string[];
};

type RecipeDetailArtifact = {
  id: string;
  type: "recipe_detail";
  recipe: RecipeDetail;
};

const SLOT_BY_MEAL: Record<string, string> = {
  breakfast: "breakfast",
  lunch: "lunch",
  dinner: "dinner",
  snack: "snack",
};

const grams = (n: number) => `${Math.round(n * 10) / 10}g`;

const MACRO_FILL = {
  protein: toneStyles[SEMANTIC_TONES.protein].meter,
  carbs: toneStyles[SEMANTIC_TONES.carbs].meter,
  fat: toneStyles[SEMANTIC_TONES.fat].meter,
} as const;

// Recipe-sheet macro tiles (README 9.4): kcal on the plain tile, each macro on
// its own tint so the figure reads as that nutrient.
const MACRO_TILE = {
  kcal: "bg-page text-ink",
  protein: "bg-sky-50 text-sky-700",
  carbs: "bg-lemon-50 text-lemon-700",
  fat: "bg-accent-50 text-accent-700",
} as const;

type Split = { key: string; label: string; grams: number; pct: number; tone: string };

/**
 * Share-of-weight strip for the three macros printed directly above it. It
 * visualises those exact grams — no new figure — and carries its own legend
 * with the percentages, so the bar is a readable chart rather than decoration.
 * Widths ease in on mount; the global reduced-motion rule flattens that.
 */
function MacroSplitBar({ splits }: { splits: Split[] }) {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGrown(true), 80);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="mt-3">
      <div
        role="img"
        aria-label={`Macro split by weight per serving: ${splits
          .map((split) => `${grams(split.grams)} ${split.label.toLowerCase()}, ${Math.round(split.pct)} percent`)
          .join("; ")}`}
        className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-track"
      >
        {splits.map((split) => (
          <span
            key={split.key}
            className="h-full rounded-full transition-[width] duration-600 ease-out-soft"
            style={{
              width: grown ? `${split.pct}%` : "0%",
              backgroundColor: split.tone,
            }}
          />
        ))}
      </div>
      <ul
        aria-hidden="true"
        className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1"
      >
        {splits.map((split) => (
          <li
            key={split.key}
            className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted"
          >
            <span
              className="h-1.5 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: split.tone }}
            />
            <span className="min-w-0 truncate">{split.label}</span>
            <span className="shrink-0 text-ink-muted">
              {Math.round(split.pct)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RecipeDetailCard({
  artifact,
  onAction,
}: ArtifactCardProps<RecipeDetailArtifact>) {
  const recipe = artifact.recipe;
  if (!recipe) {
    return (
      <Card padding="sm" className="min-w-0 max-w-full">
        <EmptyState
          size="inline"
          icon={ChefHat}
          title="Recipe not found."
          description="Ask for another recipe and it will show up here."
        />
      </Card>
    );
  }
  const slot = SLOT_BY_MEAL[recipe.meal?.toLowerCase()] ?? "dinner";
  const ingredients = recipe.ingredients ?? [];
  const steps = recipe.steps ?? [];
  const tags = recipe.tags ?? [];

  const macros = [
    { key: "kcal", label: "kcal", value: `${Math.round(recipe.perServing.calories)}`, tile: MACRO_TILE.kcal },
    { key: "protein", label: "Protein", value: grams(recipe.perServing.protein), tile: MACRO_TILE.protein },
    { key: "carbs", label: "Carbs", value: grams(recipe.perServing.carbs), tile: MACRO_TILE.carbs },
    { key: "fat", label: "Fat", value: grams(recipe.perServing.fat), tile: MACRO_TILE.fat },
  ];

  // Gram split of the three macros already printed above — the bar visualises
  // those exact numbers, it does not introduce any new figure.
  const gramTotal =
    recipe.perServing.protein + recipe.perServing.carbs + recipe.perServing.fat;
  const splits: Split[] =
    gramTotal > 0
      ? [
          { key: "protein", label: "Protein", grams: recipe.perServing.protein, pct: (recipe.perServing.protein / gramTotal) * 100, tone: MACRO_FILL.protein },
          { key: "carbs", label: "Carbs", grams: recipe.perServing.carbs, pct: (recipe.perServing.carbs / gramTotal) * 100, tone: MACRO_FILL.carbs },
          { key: "fat", label: "Fat", grams: recipe.perServing.fat, pct: (recipe.perServing.fat / gramTotal) * 100, tone: MACRO_FILL.fat },
        ].filter((split) => split.pct > 0)
      : [];

  return (
    <Card padding="sm" className="min-w-0 max-w-full">
      <div className="type-eyebrow tracking-[0.14em] text-primary-700">Recipe</div>
      <h3 className="type-card-title mt-1.5 text-[21px] text-ink">{recipe.title}</h3>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <Badge variant="neutral" size="sm">
          <Clock className="size-3" strokeWidth={2.25} aria-hidden="true" />
          {recipe.minutes} min
        </Badge>
        <Badge variant="neutral" size="sm">
          <Users className="size-3" strokeWidth={2.25} aria-hidden="true" />
          {recipe.servings} serving{recipe.servings === 1 ? "" : "s"}
        </Badge>
        <Badge variant="default" size="sm" className="capitalize">
          {recipe.meal}
        </Badge>
        {tags.slice(0, 3).map((tag) => (
          <Badge key={tag} variant="info" size="sm" className="max-w-full">
            <span className="min-w-0 truncate">{tag}</span>
          </Badge>
        ))}
        {tags.length > 3 && (
          <Badge variant="neutral" size="sm">
            +{tags.length - 3}
          </Badge>
        )}
      </div>

      <div className="mt-4">
        <p className="type-eyebrow tracking-[0.14em] text-primary-700">per serving</p>
        <ul className="mt-2 grid grid-cols-4 gap-1.5">
          {macros.map((macro) => (
            <li
              key={macro.key}
              className={`flex min-h-11 min-w-0 flex-col items-center justify-center rounded-inner px-1 py-2.5 text-center ${macro.tile}`}
            >
              {/* Never truncated: at 320px these wrap instead of clipping. */}
              <p className="type-figure w-full text-[20px]">{macro.value}</p>
              <p className="mt-1 w-full truncate text-xs font-semibold">{macro.label}</p>
            </li>
          ))}
        </ul>
        {splits.length > 0 && <MacroSplitBar splits={splits} />}
      </div>

      <details className="group mt-4 overflow-hidden rounded-inner border border-hairline">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-bold text-ink transition-colors [&::-webkit-details-marker]:hidden hover:bg-page">
          Ingredients ({ingredients.length})
          <ChevronRight
            aria-hidden="true"
            strokeWidth={2.4}
            className="size-4 shrink-0 text-primary-700 transition-transform duration-200 ease-out-soft group-open:rotate-90"
          />
        </summary>
        <div className="border-t border-hairline-soft px-3.5 pb-1">
          {ingredients.length === 0 ? (
            <p className="py-2.5 text-sm text-ink-muted">No ingredients listed.</p>
          ) : (
            <ul className="divide-y divide-hairline-soft">
              {ingredients.map((ing, i) => (
                <li
                  key={`${ing.item}-${i}`}
                  className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                >
                  <span className="min-w-0 font-semibold text-ink">{ing.item}</span>
                  <span className="shrink-0 text-ink-muted">{ing.amount}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      {steps.length > 0 && (
        <section className="mt-4">
          <h4 className="type-eyebrow tracking-[0.14em] text-primary-700">
            Steps ({steps.length})
          </h4>
          <ol className="mt-2 max-h-48 list-none space-y-2 overflow-y-auto overscroll-contain pr-1">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-normal text-ink">
                <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-mint-block text-xs font-bold text-primary-800">
                  {i + 1}
                </span>
                <span className="min-w-0">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="fw-artifact-actions mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          aria-label={`Log ${recipe.title} as a ${slot} meal`}
          onClick={() =>
            onAction({
              kind: "invoke_tool",
              name: "log_recipe_as_meal",
              input: { recipe_id: recipe.id, servings: 1, meal_slot: slot },
            })
          }
        >
          <UtensilsCrossed className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
          Log as meal
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-label={`Add ${recipe.title} ingredients to grocery list`}
          onClick={() =>
            onAction({
              kind: "invoke_tool",
              name: "add_recipe_to_grocery_list",
              input: { recipe_id: recipe.id },
            })
          }
        >
          <ShoppingCart className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
          Add to grocery list
        </Button>
      </div>
    </Card>
  );
}
