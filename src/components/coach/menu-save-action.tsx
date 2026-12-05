"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, Info, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { formatMealType, type MealType } from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";

const mealTypes: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

const fieldClass =
  "mt-1 h-12 w-full rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong transition-shadow duration-200 ease-out-soft focus:outline-none focus-visible:outline-none! focus-visible:ring-2 focus-visible:ring-primary-500";

const labelClass = "text-[13px] font-semibold text-ink";

export type MenuSaveOption = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence: string;
  sourceNote: string;
};

export function MenuSaveAction({ option }: { option: MenuSaveOption }) {
  const { addMeal } = useDayLog();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [mealType, setMealType] = useState<MealType>("dinner");
  const [calories, setCalories] = useState(option.calories);
  const [protein, setProtein] = useState(option.protein);
  const [carbs, setCarbs] = useState(option.carbs);
  const [fat, setFat] = useState(option.fat);

  if (saved) {
    return (
      <div
        role="status"
        className="mt-4 flex items-center gap-2.5 rounded-inner bg-mint-block px-3.5 py-3 text-sm font-bold text-primary-800 duration-300 ease-out-soft animate-in fade-in zoom-in-95"
      >
        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
        <span className="min-w-0">
          Saved to today&apos;s {formatMealType(mealType).toLowerCase()}.
        </span>
      </div>
    );
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="secondary"
        className="mt-3 w-full"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
        Review and save
      </Button>
    );
  }

  return (
    // Inset editor: the parent card already owns the elevation, so this panel
    // is a flat tile rather than a second card.
    <div className="mt-3 rounded-inner bg-page p-3 duration-300 ease-out-soft animate-in fade-in slide-in-from-top-1">
      {/* Two columns from the smallest width up: four single-token numeric
          fields stacked in one column made the editor twice as tall as the
          card it sits in, and each cell still clears 44px at 320px. */}
      <div className="grid grid-cols-2 gap-2">
        <label className="block col-span-2">
          <span className={labelClass}>Meal</span>
          {/* Native select chrome differs per platform and broke the field
              rhythm; the control is flattened and given the app's own chevron. */}
          <span className="relative block">
            <select
              value={mealType}
              onChange={(event) => setMealType(event.target.value as MealType)}
              className={cn(fieldClass, "appearance-none pr-11")}
            >
              {mealTypes.map((type) => (
                <option key={type} value={type}>
                  {formatMealType(type)}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-4 top-1/2 mt-0.5 size-4 -translate-y-1/2 text-primary-700"
              strokeWidth={2}
            />
          </span>
        </label>
        <NumberField label="Cal" unit="kcal" value={calories} onChange={setCalories} />
        <NumberField label="Pro" unit="g" value={protein} onChange={setProtein} />
        <NumberField label="Carb" unit="g" value={carbs} onChange={setCarbs} />
        <NumberField label="Fat" unit="g" value={fat} onChange={setFat} />
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-normal text-ink-muted">
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary-700" strokeWidth={2} />
        <span className="min-w-0">
          {option.confidence} · {option.sourceNote}
        </span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          onClick={() => {
            addMeal({
              mealType,
              name: option.name,
              items: [
                {
                  name: option.name,
                  servings: 1,
                  calories: Math.max(0, calories),
                  protein: Math.max(0, protein),
                  carbs: Math.max(0, carbs),
                  fat: Math.max(0, fat),
                },
              ],
            });
            setSaved(true);
          }}
        >
          <Save aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
          Save meal
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setOpen(false)}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

function NumberField({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <span className="relative block">
        <input
          type="number"
          min={0}
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          // Spinner arrows sit on top of the unit and are useless for a
          // three-digit macro edit, so the field keeps the text-input shape.
          className={cn(
            fieldClass,
            "pr-11 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          )}
        />
        {/* The unit is stated once, next to the figure, instead of being
            implied by an abbreviated label. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-4 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-ink-muted"
        >
          {unit}
        </span>
      </span>
    </label>
  );
}
