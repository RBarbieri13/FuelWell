"use client";

import { ChevronRight, Clock, SearchX, ChefHat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SEMANTIC_TONES, toneStyles } from "@/lib/design/tones";
import type { ArtifactCardProps } from "./contract";
import { CardHead } from "./card-family";

type RecipeRow = {
  id: string;
  title: string;
  meal: string;
  minutes: number;
  perServing: { calories: number; protein: number; carbs: number; fat: number; fiber: number };
  tags: string[];
};

type RecipeListArtifact = {
  id: string;
  type: "recipe_list";
  recipes: RecipeRow[];
};

const PROTEIN_TEXT = toneStyles[SEMANTIC_TONES.protein].text;

export function RecipeListCard({
  artifact,
  onAction,
}: ArtifactCardProps<RecipeListArtifact>) {
  const recipes = artifact.recipes ?? [];

  return (
    <Card padding="sm" className="min-w-0 max-w-full">
      <CardHead
        icon={ChefHat}
        eyebrow="Recipes"
        title={recipes.length > 0 ? `${recipes.length} ${recipes.length === 1 ? "recipe" : "recipes"} that fit` : "No recipes match"}
        meta={recipes.length > 0 ? "Values per serving" : undefined}
      />

      {recipes.length === 0 ? (
        <EmptyState
          size="inline"
          icon={SearchX}
          title="No recipes match"
          description="Try loosening the filters."
          className="mt-3"
        />
      ) : (
        <ul className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
          {recipes.map((recipe) => {
            const tag = (recipe.tags ?? [])[0];
            return (
              <li key={recipe.id}>
                <button
                  type="button"
                  aria-label={`View ${recipe.title} recipe`}
                  onClick={() =>
                    onAction({
                      kind: "invoke_tool",
                      name: "get_recipe_detail",
                      input: { recipe_id: recipe.id },
                    })
                  }
                  className="fw-press flex min-h-11 w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-page"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                      {recipe.title}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink-muted">
                      <span className="capitalize">{recipe.meal}</span>
                      <span aria-hidden="true">·</span>
                      <Clock className="size-3 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                      <span className="shrink-0">{recipe.minutes} min</span>
                      {tag && (
                        <Badge variant="info" size="sm" className="min-w-0 max-w-[9rem]">
                          <span className="min-w-0 truncate">{tag}</span>
                        </Badge>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="flex items-baseline justify-end gap-1">
                      <span className="type-figure text-[19px] text-ink">
                        {Math.round(recipe.perServing.calories)}
                      </span>
                      <span className="text-xs text-ink-muted">kcal</span>
                    </span>
                    <span className={`mt-1 block text-xs font-bold ${PROTEIN_TEXT}`}>
                      {`${Math.round(recipe.perServing.protein * 10) / 10}g P`}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    strokeWidth={2}
                    className="size-4 shrink-0 text-primary-700"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
