"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Stepper } from "@/components/patterns/stepper";
import { PreferenceToggle } from "@/components/food/preference-toggle";
import { BudgetMeters, MacroTiles, mealWord } from "@/components/log/log-parts";
import { cn } from "@/lib/utils/cn";
import type { FoodItem } from "@/lib/food-database";
import type { MacroTotals, MealType, NutritionSource } from "@/lib/fuelwell-data";
import {
  cleanServingLabel,
  foodSource,
  formatServings,
  portionTotals,
  scaleTotals,
  standardServing,
  trayItemFromFood,
  type TrayItem,
} from "@/lib/log/meal-tray";

const MAX_AMOUNT = 5000;

export type PortionPickerProps = {
  food: FoodItem | null;
  onClose: () => void;
  mealType: MealType;
  /** barcode_sample when the food came from a scan. */
  source?: NutritionSource;
  /** What is already eaten plus what is already in the tray. */
  eaten: MacroTotals;
  targets: MacroTotals | null;
  onAddToTray: (item: TrayItem) => void;
  onLogNow: (item: TrayItem) => void;
};

/** Serving chips, a half-step stepper, macro tiles and the day readout, in a sheet (LOG-04). */
export function PortionPicker(props: PortionPickerProps) {
  const food = props.food;
  return (
    <Sheet
      open={food !== null}
      onOpenChange={(open) => !open && props.onClose()}
      eyebrow={food ? `${food.categoryLabel} · ${food.category === "expanded_ingredients" ? "Estimate" : "Food database"}` : undefined}
      title={food?.name ?? ""}
      closeLabel="Close portion picker"
    >
      {food && <PortionBody key={food.id} {...props} food={food} />}
    </Sheet>
  );
}

function PortionBody({ food, mealType, source, eaten, targets, onAddToTray, onLogNow }: PortionPickerProps & { food: FoodItem }) {
  const servingsList = food.commonServings.length > 0 ? food.commonServings : [standardServing(food)];
  const [serving, setServing] = useState(() => standardServing(food));
  const [servings, setServings] = useState(1);
  const [typing, setTyping] = useState(false);
  const [grams, setGrams] = useState("");
  const unit = food.servingUnit;
  const typed = Number(grams);
  const typedValid = grams.trim() !== "" && typed > 0 && typed <= MAX_AMOUNT;
  const amount = typing && typedValid ? typed : serving.amount * servings;
  const totals = typing && typedValid ? portionTotals(food, typed) : scaleTotals(portionTotals(food, serving.amount), servings);
  const nutritionSource = foodSource(food, source ?? "food_database");
  const meal = mealWord(mealType);
  const blocked = typing && !typedValid;

  function item(): TrayItem {
    if (typing && typedValid) {
      return trayItemFromFood(food, { label: `${typed} ${unit}`, amount: typed }, 1, nutritionSource);
    }
    return trayItemFromFood(food, serving, servings, nutritionSource);
  }

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Serving" className="flex flex-wrap gap-2">
        {servingsList.map((option) => {
          const on = !typing && option.label === serving.label;
          return (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setTyping(false);
                setServing(option);
              }}
              className={cn(
                "fw-press inline-flex min-h-11 items-center rounded-full px-4 text-[14px] font-bold transition-colors",
                on ? "bg-primary-700 text-white" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
            >
              {cleanServingLabel(option.label)}
            </button>
          );
        })}
      </div>

      {!typing ? (
        <div className="flex items-center justify-between gap-3 rounded-card bg-surface px-3 py-3 ring-1 ring-inset ring-hairline">
          <Stepper
            label="Servings"
            value={servings}
            onChange={setServings}
            min={0.5}
            max={10}
            step={0.5}
            valueText={`${formatServings(servings)} servings`}
          />
          <p className="min-w-0 text-right text-sm text-ink-muted">
            <span className="block type-figure text-[26px] leading-none text-ink">{formatServings(servings)}</span>
            {servings === 1 ? "serving" : "servings"} · {Math.round(amount)} {unit}
          </p>
        </div>
      ) : (
        <div>
          <label htmlFor="portion-grams" className="mb-1.5 block text-sm font-semibold text-ink">
            Amount in {unit}
          </label>
          <input
            id="portion-grams"
            type="number"
            inputMode="decimal"
            min={0}
            max={MAX_AMOUNT}
            value={grams}
            onChange={(event) => setGrams(event.target.value)}
            aria-invalid={grams.trim() !== "" && !typedValid ? "true" : undefined}
            className={cn(
              "h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset transition-shadow focus:outline-none focus-visible:outline-none! focus:ring-2",
              grams.trim() !== "" && !typedValid ? "ring-accent-400 focus:ring-accent-400" : "ring-hairline-strong focus:ring-primary-500",
            )}
          />
          {grams.trim() !== "" && !typedValid && (
            <p className="mt-1.5 text-[13px] leading-5 text-accent-700" role="alert">
              {typed > MAX_AMOUNT
                ? `Amounts above ${MAX_AMOUNT.toLocaleString()} ${unit} usually mean a typo. Check the number.`
                : "Enter an amount greater than 0."}
            </p>
          )}
        </div>
      )}

      <MacroTiles totals={totals} />
      <BudgetMeters eaten={eaten} adding={totals} targets={targets} />

      <div className="flex items-center gap-2">
        <PreferenceToggle id={food.id} />
        <button
          type="button"
          disabled={blocked}
          onClick={() => onAddToTray(item())}
          className="fw-press inline-flex min-h-12 min-w-0 flex-1 items-center justify-center rounded-full bg-primary-700 px-4 text-[15px] font-bold text-white transition-colors hover:bg-primary-800 disabled:opacity-50"
        >
          Add to {meal} · {totals.calories.toLocaleString()} kcal
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
        <button
          type="button"
          disabled={blocked}
          onClick={() => onLogNow(item())}
          className="fw-press inline-flex min-h-11 items-center rounded-full px-3.5 font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 disabled:opacity-50"
        >
          Log on its own now
        </button>
        <button
          type="button"
          onClick={() => {
            if (!typing) setGrams(String(Math.round(amount)));
            setTyping(!typing);
          }}
          className="inline-flex min-h-11 items-center px-1"
        >
          {typing ? (
            "Use servings"
          ) : (
            <>
              Or type grams&nbsp;
              <span className="font-bold text-ink underline underline-offset-4">
                {Math.round(amount)} {unit}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
