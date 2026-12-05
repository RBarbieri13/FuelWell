"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils/cn";
import { formatMealType, type MealRecord, type MealType } from "@/lib/fuelwell-data";
import { addMeal } from "@/lib/use-day-log";
import { MEAL_ORDER } from "@/lib/nutrition-day";

/** One field recipe for every control in these sheets (README 8.6). */
export const FIELD_CLASS =
  "h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong outline-none transition-shadow duration-200 ease-out-soft placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-primary-500";

const FIELD_LABEL_CLASS = "mb-1.5 block text-[13px] font-semibold text-ink";

/** Returns a number within [0, max], or null when the string is not valid. */
export function parseMacro(value: string, max: number): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return n;
}

/**
 * Quick add by numbers: a meal from a name and its macros, for food the
 * search does not know. Opens as a sheet instead of a panel that pushes the
 * page down; the full logger stays one tap away for search and barcode.
 * `onAdded` lets the page offer Undo from its own toast.
 */
export function QuickAddSheet({
  open,
  onOpenChange,
  defaultMealType,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMealType: MealType;
  onAdded?: (meal: MealRecord) => void;
}) {
  const [mealType, setMealType] = useState<MealType | null>(null);
  const [itemName, setItemName] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const slot = mealType ?? defaultMealType;

  const parsedCalories = parseMacro(calories, 10000);
  const canSubmit = itemName.trim().length > 0 || parsedCalories !== null;

  async function addQuickMeal() {
    if (!canSubmit || saving) return;
    const name = itemName.trim() || `${formatMealType(slot)} entry`;
    setSaving(true);
    setError(null);
    const result = await addMeal({
      mealType: slot,
      name,
      items: [
        {
          name,
          servings: 1,
          calories: parsedCalories ?? 0,
          protein: parseMacro(protein, 1000) ?? 0,
          carbs: parseMacro(carbs, 1000) ?? 0,
          fat: parseMacro(fat, 1000) ?? 0,
          nutritionSource: "manual",
        },
      ],
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setItemName("");
    setCalories("");
    setProtein("");
    setCarbs("");
    setFat("");
    setMealType(null);
    onOpenChange(false);
    onAdded?.(result.value);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} eyebrow="Quick add" title="Add by numbers" closeLabel="Close quick add">
      <div className="space-y-4">
        <div role="group" aria-label="Meal" className="flex flex-wrap gap-2">
          {MEAL_ORDER.map((type) => (
            <Chip key={type} selected={slot === type} onClick={() => setMealType(type)} className="px-4">
              {formatMealType(type)}
            </Chip>
          ))}
        </div>
        <label className="block min-w-0">
          <span className={FIELD_LABEL_CLASS}>Food</span>
          <input
            value={itemName}
            onChange={(event) => setItemName(event.target.value)}
            placeholder="Food or meal name"
            className={FIELD_CLASS}
          />
        </label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MacroInput label="Calories" value={calories} onChange={setCalories} />
          <MacroInput label="Protein g" value={protein} onChange={setProtein} />
          <MacroInput label="Carbs g" value={carbs} onChange={setCarbs} />
          <MacroInput label="Fat g" value={fat} onChange={setFat} />
        </div>
        <p
          className={cn("text-xs leading-normal", error ? "font-semibold text-accent-700" : "text-ink-muted")}
          aria-live="polite"
        >
          {error ??
            (canSubmit
              ? "Counts toward today's totals as soon as you add it."
              : "Add a food name or a calorie figure to enable Add.")}
        </p>
        <Button type="button" size="lg" onClick={addQuickMeal} disabled={!canSubmit} loading={saving} className="w-full">
          <Plus className="size-4" strokeWidth={2.4} />
          Add to {formatMealType(slot).toLowerCase()}
        </Button>
        <Link
          href={`/app/log?meal=${slot}`}
          className={cn(buttonBaseStyles, buttonVariantStyles.ghost, buttonSizeStyles.md, "w-full")}
        >
          Search the full logger
          <ArrowRight className="size-3.5" strokeWidth={2.4} />
        </Link>
      </div>
    </Sheet>
  );
}

export function MacroInput({
  label,
  value,
  onChange,
  compact = false,
  inputClassName,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
  inputClassName?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className={cn("mb-1.5 block font-semibold", compact ? "text-xs text-ink-muted" : "text-[13px] text-ink")}>
        {label}
      </span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0"
        className={cn(FIELD_CLASS, "px-3.5", inputClassName)}
        aria-label={label}
      />
    </label>
  );
}
