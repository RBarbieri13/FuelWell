"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Plus, Utensils } from "lucide-react";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { MintBlock } from "@/components/ui/mint-block";
import { cn } from "@/lib/utils/cn";
import {
  buildScoreContributors,
  calculateHealthScore,
  formatMealType,
  remaining,
  type MacroTargets,
  type MacroTotals,
  type MealType,
} from "@/lib/fuelwell-data";
import { rankGapClosers, type GapCloser } from "@/lib/gap-closers";
import { nextOpenMeal } from "@/lib/next-open-meal";
import { MAIN_MEALS, MEAL_ORDER, slotProteinTarget } from "@/lib/nutrition-day";
import { usePreferences, usePreferencesStatus } from "@/lib/use-preferences";
import { useLocalHour } from "./nutrition-detail";

const primaryLg = cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "mt-3.5 w-full md:w-auto md:px-6");

/** Score after adding one suggestion to today's totals; same rules as the score itself. */
export function whatIfScore(totals: MacroTotals, targets: MacroTargets, mealCount: number, closer: GapCloser) {
  const next: MacroTotals = {
    calories: totals.calories + closer.item.calories,
    protein: totals.protein + closer.item.protein,
    carbs: totals.carbs + closer.item.carbs,
    fat: totals.fat + closer.item.fat,
  };
  return calculateHealthScore(buildScoreContributors(next, targets, mealCount + 1));
}

/**
 * The biggest lever on the score: the top suggestion for the next open meal
 * and the score it would give. Runs on the client because the slot follows
 * the local clock and suggestions leave out the account's allergies.
 */
export function ScoreLever({
  totals,
  targets,
  mealCount,
  score,
  loggedTypes,
}: {
  totals: MacroTotals;
  targets: MacroTargets;
  mealCount: number;
  score: number | null;
  loggedTypes: MealType[];
}) {
  const hour = useLocalHour();
  const { allergies } = usePreferences();
  const preferencesStatus = usePreferencesStatus();
  const slot: MealType = useMemo(() => {
    if (hour === null) return MAIN_MEALS.find((meal) => !loggedTypes.includes(meal)) ?? "snack";
    const now = new Date();
    now.setHours(hour, 0, 0, 0);
    return nextOpenMeal(loggedTypes, now);
  }, [hour, loggedTypes]);

  const lever = useMemo(() => {
    if (score === null || preferencesStatus !== "ready") return null;
    const left = {
      calories: remaining(totals.calories, targets.calories),
      protein: remaining(totals.protein, targets.protein),
      carbs: remaining(totals.carbs, targets.carbs),
      fat: remaining(totals.fat, targets.fat),
    };
    // Same aim as the gap block on Nutrition, so "See dinner ideas" lands on this suggestion.
    const open = MEAL_ORDER.slice(MEAL_ORDER.indexOf(slot)).filter((meal) => !loggedTypes.includes(meal));
    const aim = slot === "snack" ? Math.min(left.protein, 30) : slotProteinTarget(left.protein, open.length);
    let best: { closer: GapCloser; next: number } | null = null;
    for (const closer of rankGapClosers({ slot, left, proteinAim: Math.max(aim, 10), allergies })) {
      const next = whatIfScore(totals, targets, mealCount, closer);
      if (next !== null && next > score && (!best || next > best.next)) best = { closer, next };
    }
    return best;
  }, [allergies, loggedTypes, mealCount, preferencesStatus, score, slot, targets, totals]);

  const word = formatMealType(slot).toLowerCase();

  if (score === null) {
    return (
      <MintBlock as="section" eyebrow="Start the score" statement={`Log ${word} and the score starts from real food.`}>
        <Link href={`/app/log?meal=${slot}`} className={primaryLg}>
          <Plus className="size-4" strokeWidth={2.4} />
          Log {word}
        </Link>
      </MintBlock>
    );
  }

  if (preferencesStatus !== "ready") {
    return (
      <MintBlock
        as="section"
        eyebrow="Biggest lever"
        statement={
          preferencesStatus === "loading"
            ? "Checking your saved allergies before suggesting a meal."
            : "Meal suggestions are off because your saved allergies could not load."
        }
      />
    );
  }

  if (!lever) {
    return (
      <MintBlock
        as="section"
        eyebrow="Biggest lever"
        statement="Today's targets are covered, so no single meal moves the score much now."
      />
    );
  }

  return (
    <MintBlock
      as="section"
      eyebrow="Biggest lever"
      statement={`A ${lever.closer.item.calories.toLocaleString("en-US")} kcal ${word} with ${lever.closer.item.protein}g protein takes today to ${lever.next}.`}
    >
      <p className="mt-1.5 text-[13px] leading-normal text-ink-muted">{lever.closer.title}</p>
      <Link href="/app/nutrition#closes-the-gap" className={primaryLg}>
        <Utensils className="size-4" strokeWidth={2.2} />
        See {word} ideas
      </Link>
    </MintBlock>
  );
}
