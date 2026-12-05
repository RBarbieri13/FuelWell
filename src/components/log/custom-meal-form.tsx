"use client";

import { useRef, useState } from "react";
import { Check, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";
import type { MacroTotals } from "@/lib/fuelwell-data";
import { caloriesFromMacros } from "@/lib/log/meal-tray";

export type CustomMealDraft = {
  name: string;
  portionLabel: string;
  totals: MacroTotals;
};

type FieldKey = "protein" | "carbs" | "fat" | "calories";

const FIELDS: { key: FieldKey; label: string; max: number; accent: string }[] = [
  { key: "protein", label: "Protein g", max: 1000, accent: "var(--color-macro-protein)" },
  { key: "carbs", label: "Carbs g", max: 1000, accent: "var(--color-macro-carbs)" },
  { key: "fat", label: "Fat g", max: 1000, accent: "var(--color-macro-fat)" },
  { key: "calories", label: "Calories", max: 10000, accent: "var(--color-macro-calories)" },
];

const PORTIONS = ["Serving", "Bowl", "Plate"] as const;

const FIELD_BASE =
  "h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset transition-shadow placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2";
const FIELD_OK = "ring-hairline-strong focus:ring-primary-500";
const FIELD_INVALID = "ring-accent-400 focus:ring-accent-400";

function parseMacro(value: string, max: number): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return n;
}

/**
 * Your own meal (LOG-10): short labels, portion chips, and the calories the macros add up to.
 * Empty calories use that sum, which the field shows as its placeholder.
 */
export function CustomMealForm({
  mealTypeLabel,
  onSubmit,
}: {
  mealTypeLabel: string;
  onSubmit: (draft: CustomMealDraft) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [portion, setPortion] = useState<string>("Serving");
  const [otherPortion, setOtherPortion] = useState("");
  const [values, setValues] = useState<Record<FieldKey, string>>({ protein: "", carbs: "", fat: "", calories: "" });
  const [touched, setTouched] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const firstMacroRef = useRef<HTMLInputElement>(null);

  const parsed = Object.fromEntries(FIELDS.map((field) => [field.key, parseMacro(values[field.key], field.max)])) as Record<FieldKey, number | null>;
  const macrosValid = parsed.protein !== null && parsed.carbs !== null && parsed.fat !== null;
  const suggested = macrosValid ? caloriesFromMacros({ protein: parsed.protein!, carbs: parsed.carbs!, fat: parsed.fat! }) : null;
  const calories = values.calories.trim() === "" ? suggested : parsed.calories;
  const nameValid = name.trim().length > 0;
  const numbersValid = macrosValid && calories !== null;
  const overMax = FIELDS.some((field) => values[field.key].trim() !== "" && Number(values[field.key]) > field.max);
  const canSubmit = nameValid && numbersValid;
  const portionLabel = portion === "Other" ? otherPortion.trim() || "1 serving" : `1 ${portion.toLowerCase()}`;

  function reset() {
    setName("");
    setPortion("Serving");
    setOtherPortion("");
    setValues({ protein: "", carbs: "", fat: "", calories: "" });
    setTouched(false);
  }

  function handleSubmit() {
    setTouched(true);
    if (!canSubmit) {
      (!nameValid ? nameRef : firstMacroRef).current?.focus();
      return;
    }
    onSubmit({
      name: name.trim(),
      portionLabel,
      totals: { calories: calories!, protein: parsed.protein!, carbs: parsed.carbs!, fat: parsed.fat! },
    });
    reset();
    setOpen(false);
  }

  if (!open) {
    return (
      <Button type="button" variant="secondary" size="lg" className="w-full" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
        Add your own meal
      </Button>
    );
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="type-card-title text-[20px] text-ink">Your own meal</h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            reset();
            setOpen(false);
          }}
        >
          Cancel
        </Button>
      </div>

      <div>
        <label htmlFor="custom-meal-name" className="mb-1.5 block text-sm font-semibold text-ink">
          Name
        </label>
        <input
          id="custom-meal-name"
          ref={nameRef}
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Homemade chili"
          aria-invalid={touched && !nameValid ? "true" : undefined}
          maxLength={120}
          autoFocus
          className={cn(FIELD_BASE, touched && !nameValid ? FIELD_INVALID : FIELD_OK)}
        />
        {touched && !nameValid && (
          <p className="mt-1 px-1 text-[13px] text-accent-700" role="alert">
            Add a meal name.
          </p>
        )}
      </div>

      <div>
        <p id="custom-meal-portion" className="mb-1.5 text-sm font-semibold text-ink">
          Portion
        </p>
        <div role="radiogroup" aria-labelledby="custom-meal-portion" className="flex flex-wrap gap-2">
          {[...PORTIONS, "Other"].map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={portion === option}
              onClick={() => setPortion(option)}
              className={cn(
                "fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold transition-colors",
                portion === option ? "bg-primary-700 text-white" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
            >
              {option === "Other" && <Pencil className="size-3.5" strokeWidth={2.2} aria-hidden="true" />}
              {option}
            </button>
          ))}
        </div>
        {portion === "Other" && (
          <input
            type="text"
            value={otherPortion}
            onChange={(event) => setOtherPortion(event.target.value)}
            placeholder="2 slices"
            aria-label="Portion"
            maxLength={60}
            className={cn(FIELD_BASE, FIELD_OK, "mt-2")}
          />
        )}
      </div>

      <div className="rounded-inner bg-page p-3">
        <div className="grid grid-cols-2 gap-x-2 gap-y-3">
          {FIELDS.map((field) => {
            const invalid = touched && (field.key === "calories" ? calories === null && macrosValid : parsed[field.key] === null);
            return (
              <div key={field.key} className="min-w-0">
                <label htmlFor={`custom-${field.key}`} className="mb-1 flex items-center gap-1.5 px-1 text-[13px] font-semibold text-ink-muted">
                  <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: field.accent }} />
                  {field.label}
                </label>
                <input
                  id={`custom-${field.key}`}
                  ref={field.key === "protein" ? firstMacroRef : undefined}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={field.max}
                  aria-invalid={invalid ? "true" : undefined}
                  value={values[field.key]}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  placeholder={field.key === "calories" && suggested !== null ? String(suggested) : "0"}
                  className={cn(FIELD_BASE, invalid ? FIELD_INVALID : FIELD_OK)}
                />
              </div>
            );
          })}
        </div>
        {suggested !== null && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-inner bg-surface px-3.5 py-2.5 ring-1 ring-inset ring-hairline" role="status">
            <p className="min-w-0 text-sm text-ink">
              Macros add up to <b className="whitespace-nowrap font-bold">{suggested.toLocaleString()} kcal</b>
            </p>
            <button
              type="button"
              onClick={() => setValues((current) => ({ ...current, calories: String(suggested) }))}
              className="fw-press inline-flex min-h-11 shrink-0 items-center rounded-full px-3.5 text-[14px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
            >
              Use {suggested.toLocaleString()}
            </button>
          </div>
        )}
        {touched && !numbersValid && (
          <p className="mt-2 px-1 text-[13px] leading-5 text-accent-700" role="alert">
            {overMax
              ? "Values above 10,000 calories or 1,000 g per macro usually mean a typo. Check the numbers."
              : "Enter protein, carbs and fat as 0 or more."}
          </p>
        )}
      </div>

      <Button type="button" size="lg" className="w-full" onClick={handleSubmit}>
        <Check className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
        Add to {mealTypeLabel.toLowerCase()}
      </Button>
    </Card>
  );
}
