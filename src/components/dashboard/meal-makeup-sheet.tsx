"use client";

import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/badge";
import { PRIMARY_LINK, SMALL_LINK } from "@/components/dashboard/next-step-mint";
import { cn } from "@/lib/utils/cn";
import { formatMealType, sumMealItems, type MacroTargets, type MacroTotals, type MealRecord, type MealType } from "@/lib/fuelwell-data";
import { SampleTag, isSampleMeal } from "@/components/patterns/sample-tag";

const MAIN: readonly MealType[] = ["breakfast", "lunch", "dinner"];

/** TDY-06: what makes up today's plate, meal by meal, with the open main meals to log. */
export function MealMakeupSheet({
  open,
  onOpenChange,
  meals,
  totals,
  targets,
  sampleMeals,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meals: MealRecord[];
  totals: MacroTotals;
  targets: MacroTargets;
  sampleMeals: boolean;
}) {
  const rows: Array<{ key: string; type: MealType; meal: MealRecord | null }> = [
    ...meals.map((meal) => ({ key: meal.id, type: meal.mealType, meal })),
    ...MAIN.filter((type) => !meals.some((meal) => meal.mealType === type)).map((type) => ({ key: type, type, meal: null })),
  ].sort((a, b) => MEAL_ORDER[a.type] - MEAL_ORDER[b.type]);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Today's plate"
      title="Meal makeup"
      foot={
        <Link href="/app/nutrition" className={cn(PRIMARY_LINK, "w-full")}>
          Open meal breakdown
          <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
        </Link>
      }
    >
      <div className="flex flex-wrap justify-between gap-2">
        <Tag size="lg">
          {totals.calories.toLocaleString("en-US")} of {targets.calories.toLocaleString("en-US")} kcal
        </Tag>
        <Tag variant="info" size="lg">
          {totals.protein} of {targets.protein}g protein
        </Tag>
      </div>
      <ul className="mt-3 divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
        {rows.map(({ key, type, meal }) => {
          const mealTotals = meal ? sumMealItems(meal.items) : null;
          return (
            <li key={key} className="px-4 py-3.5">
              {meal && mealTotals ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink">
                        {formatMealType(type)}
                        {sampleMeals && isSampleMeal(meal) && <SampleTag />}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">
                        {meal.items.map((item) => item.name).join(", ") || meal.name}
                      </p>
                    </div>
                    <p className="type-figure shrink-0 whitespace-nowrap text-ink">
                      {mealTotals.calories.toLocaleString("en-US")}{" "}
                      <span className="font-sans text-xs font-normal text-ink-muted">kcal</span>
                    </p>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Tag variant="info">{mealTotals.protein}g protein</Tag>
                    <Tag variant="warning">{mealTotals.carbs}g carbs</Tag>
                    <Tag variant="error">{mealTotals.fat}g fat</Tag>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-ink">{formatMealType(type)}</p>
                    <p className="mt-0.5 text-[13px] text-ink-muted">Not logged yet</p>
                  </div>
                  <Link href={`/app/log?meal=${type}`} className={cn(SMALL_LINK, "shrink-0")}>
                    <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.6} />
                    Log {formatMealType(type).toLowerCase()}
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

const MEAL_ORDER: Record<MealType, number> = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 };
