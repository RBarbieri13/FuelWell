"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { macrosForPortion, type FoodItem } from "@/lib/food-database";
import type { MacroTotals } from "@/lib/fuelwell-data";

/** macrosForPortion returns kcal; map kcal -> calories for the meal log. */
function portionTotals(food: FoodItem, amount: number): MacroTotals {
  const m = macrosForPortion(food, amount);
  return { calories: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat };
}

/** Shared macro colour roles so a dot means the same thing here as in totals. */
const MACRO_DOTS: { key: keyof MacroTotals; short: string; color: string }[] = [
  { key: "protein", short: "protein", color: "var(--color-macro-protein)" },
  { key: "carbs", short: "carbs", color: "var(--color-macro-carbs)" },
  { key: "fat", short: "fat", color: "var(--color-macro-fat)" },
];

/**
 * One-tap portion buttons from the food's commonServings, plus a custom
 * gram/ml amount. Calling onAdd hands back the chosen amount, its label, and
 * the calorie/macro totals (kcal already mapped to calories).
 */
export function PortionPicker({
  food,
  onAdd,
}: {
  food: FoodItem;
  onAdd: (input: {
    amount: number;
    label: string;
    totals: MacroTotals;
  }) => void;
}) {
  const [customAmount, setCustomAmount] = useState("");
  const unit = food.servingUnit;
  const parsedCustom = Number(customAmount);
  const MAX_AMOUNT = 5000;
  const customTooBig =
    customAmount.trim() !== "" && Number.isFinite(parsedCustom) && parsedCustom > MAX_AMOUNT;
  const customValid =
    customAmount.trim() !== "" && parsedCustom > 0 && parsedCustom <= MAX_AMOUNT;
  const largestPortionCalories = food.commonServings.reduce(
    (max, serving) => Math.max(max, portionTotals(food, serving.amount).calories),
    0
  );

  return (
    // Hides the quick log pill while a portion is being picked (shell rule).
    <div data-fw-quick-log-hide="" className="space-y-4">
      <div className="rounded-inner bg-surface px-4 py-3 ring-1 ring-inset ring-hairline">
        <p className="text-[15px] font-semibold leading-snug text-ink">{food.name}</p>
        <p className="mt-0.5 text-[13px] leading-normal text-ink-muted">
          {food.category === "expanded_ingredients" ? "Generated preparation estimate" : "Food database estimate"} &middot; per 100{unit}:{" "}
          {food.per100.kcal} kcal,{" "}
          {food.per100.protein}g protein
        </p>
      </div>

      <div>
        <p className="mb-2 type-eyebrow text-primary-700">
          One-tap portions — tapping logs instantly
        </p>
        <div className="grid gap-2">
          {food.commonServings.map((serving) => {
            const totals = portionTotals(food, serving.amount);
            // Relative bar across the offered portions only. It is a comparison
            // of these three real values against each other — not a percentage
            // of any target — so the axis note below says exactly that.
            const share =
              largestPortionCalories > 0
                ? Math.max(6, (totals.calories / largestPortionCalories) * 100)
                : 0;
            return (
              <button
                key={serving.label}
                type="button"
                onClick={() =>
                  onAdd({
                    amount: serving.amount,
                    label: serving.label,
                    totals,
                  })
                }
                aria-label={`Log ${serving.label}: ${totals.calories.toLocaleString()} kcal, ${totals.protein}g protein, ${totals.carbs}g carbs, ${totals.fat}g fat`}
                className="fw-press w-full rounded-inner bg-surface px-4 py-3 text-left ring-1 ring-inset ring-hairline transition-colors hover:ring-primary-200"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold leading-snug text-ink">{serving.label}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-muted">
                      {MACRO_DOTS.map((macro) => (
                        <span
                          key={macro.key}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span
                            aria-hidden="true"
                            className="size-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: macro.color }}
                          />
                          {totals[macro.key]}g{" "}
                          {macro.short}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2.5">
                    <span className="whitespace-nowrap text-right">
                      <span className="type-figure text-[19px] text-ink">
                        {totals.calories.toLocaleString()}
                      </span>
                      <span className="ml-1 text-xs text-ink-muted">
                        kcal
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="inline-flex size-8 items-center justify-center rounded-full bg-primary-700 text-white"
                    >
                      <Plus className="size-4" strokeWidth={2.6} />
                    </span>
                  </span>
                </span>
                {/* Size-comparison rail. Three portion buttons with only numbers
                    make the reader do the arithmetic; the bar does it for them. */}
                <span
                  aria-hidden="true"
                  className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-track"
                >
                  <span
                    className="block h-full rounded-full transition-[width] duration-600 ease-out-soft"
                    style={{
                      width: `${share}%`,
                      backgroundColor: "var(--color-macro-calories)",
                    }}
                  />
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">
          Bars compare these portions to each other, not to your daily target
        </p>
      </div>

      <div>
        <p className="mb-2 type-eyebrow text-primary-700">
          Custom amount ({unit})
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={MAX_AMOUNT}
            value={customAmount}
            onChange={(event) => setCustomAmount(event.target.value)}
            placeholder={`Amount in ${unit}`}
            aria-label={`Custom amount in ${unit}`}
            aria-invalid={customAmount.trim() !== "" && !customValid ? "true" : undefined}
            className={cn(
              "h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset transition-shadow placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2",
              customAmount.trim() !== "" && !customValid
                ? "ring-accent-400 focus:ring-accent-400"
                : "ring-hairline-strong focus:ring-primary-500"
            )}
          />
          <Button
            type="button"
            size="md"
            className="h-12 shrink-0 sm:w-auto"
            disabled={!customValid}
            onClick={() => {
              if (!customValid) return;
              const totals = portionTotals(food, parsedCustom);
              onAdd({
                amount: parsedCustom,
                label: `${parsedCustom} ${unit}`,
                totals,
              });
            }}
          >
            <Check className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
            Log custom amount
          </Button>
        </div>
        {customAmount.trim() !== "" && !customValid && (
          <p className="mt-1.5 text-[13px] leading-5 text-accent-700" role="alert">
            {customTooBig
              ? `Amounts above ${MAX_AMOUNT.toLocaleString()} ${unit} usually mean a typo — double-check the number.`
              : "Enter an amount greater than 0."}
          </p>
        )}
      </div>
    </div>
  );
}
