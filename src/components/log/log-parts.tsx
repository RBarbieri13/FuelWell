"use client";

import { useRef, useState } from "react";
import { ChevronDown, Moon, Salad, Sun, UtensilsCrossed } from "lucide-react";
import { ResponsiveSheet } from "@/components/patterns/responsive-sheet";
import { toneStyles } from "@/lib/design/tones";
import { formatMealType, type MacroTotals, type MealType } from "@/lib/fuelwell-data";
import { cn } from "@/lib/utils/cn";

export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export const MEAL_ICONS: Record<MealType, typeof Sun> = {
  breakfast: Sun,
  lunch: Salad,
  dinner: Moon,
  snack: UtensilsCrossed,
};

export function mealWord(type: MealType) {
  return type === "snack" ? "snack" : formatMealType(type).toLowerCase();
}

const TILES: { key: keyof MacroTotals; label: string; tone: string; unit: string }[] = [
  { key: "calories", label: "kcal", tone: "bg-surface text-ink ring-1 ring-inset ring-hairline", unit: "" },
  { key: "protein", label: "protein", tone: toneStyles.sky.pill, unit: "g" },
  { key: "carbs", label: "carbs", tone: toneStyles.lemon.pill, unit: "g" },
  { key: "fat", label: "fat", tone: toneStyles.accent.pill, unit: "g" },
];

/** Four macro tiles: kcal on white, then protein, carbs and fat in their own colours. */
export function MacroTiles({ totals, className }: { totals: MacroTotals; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-4 gap-1.5", className)}>
      {TILES.map((tile) => (
        <div key={tile.key} className={cn("min-w-0 rounded-inner px-1 py-2 text-center", tile.tone)}>
          <dd className="truncate type-figure text-[20px] leading-tight">
            {Math.round(totals[tile.key]).toLocaleString()}
            {tile.unit}
          </dd>
          <dt className="mt-0.5 text-xs font-semibold text-ink-muted">{tile.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/**
 * Two meters: what is already eaten (solid) and what this adds (light), against the day's target.
 * Shows nothing until the targets have loaded.
 */
export function BudgetMeters({
  eaten,
  adding,
  targets,
  verbose = true,
}: {
  eaten: MacroTotals;
  adding: MacroTotals;
  targets: MacroTotals | null;
  verbose?: boolean;
}) {
  if (!targets) return null;
  const rows = [
    { key: "calories" as const, label: "Calories", unit: "", solid: "var(--color-macro-calories)", light: "var(--color-primary-200)" },
    { key: "protein" as const, label: "Protein", unit: "g", solid: "var(--color-macro-protein)", light: "var(--color-sky-200)" },
  ];
  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const target = Math.max(1, targets[row.key]);
        const before = Math.min(100, (eaten[row.key] / target) * 100);
        const after = Math.min(100 - before, (adding[row.key] / target) * 100);
        const left = Math.round(targets[row.key] - eaten[row.key] - adding[row.key]);
        return (
          <div key={row.key}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="font-semibold text-ink">{row.label}</span>
              <span className="text-ink-muted">
                {left >= 0 ? (
                  <>
                    <b className="font-bold text-ink">
                      {left.toLocaleString()}
                      {row.unit}
                    </b>{" "}
                    left {verbose ? "today after this" : "after"}
                  </>
                ) : (
                  <>
                    <b className="font-bold text-ink">
                      {Math.abs(left).toLocaleString()}
                      {row.unit}
                    </b>{" "}
                    over {verbose ? "today's target" : "target"}
                  </>
                )}
                {" · "}
                {Math.round(eaten[row.key] + adding[row.key]).toLocaleString()} / {Math.round(targets[row.key]).toLocaleString()}
                {row.unit}
              </span>
            </p>
            <div
              role="meter"
              aria-label={`${row.label} after this`}
              aria-valuemin={0}
              aria-valuemax={Math.round(targets[row.key])}
              aria-valuenow={Math.round(eaten[row.key] + adding[row.key])}
              className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-track"
            >
              <span className="h-full" style={{ width: `${before}%`, backgroundColor: row.solid }} />
              <span className="h-full" style={{ width: `${after}%`, backgroundColor: row.light }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A protein, carbs, fat split bar in the macro colours. */
export function MacroSplit({ totals, className }: { totals: MacroTotals; className?: string }) {
  const parts = [
    { key: "protein", value: totals.protein * 4, color: "var(--color-macro-protein)" },
    { key: "carbs", value: totals.carbs * 4, color: "var(--color-macro-carbs)" },
    { key: "fat", value: totals.fat * 9, color: "var(--color-macro-fat)" },
  ];
  const sum = parts.reduce((total, part) => total + part.value, 0);
  if (sum <= 0) return null;
  return (
    <span aria-hidden="true" className={cn("flex h-1.5 gap-0.5", className)}>
      {parts.map((part) =>
        part.value > 0 ? (
          <span key={part.key} className="h-full rounded-full" style={{ width: `${(part.value / sum) * 100}%`, backgroundColor: part.color }} />
        ) : null,
      )}
    </span>
  );
}

/** The meal slot as one pill; a sheet on phones and a popover from md picks another. */
export function MealPill({ mealType, onSelect }: { mealType: MealType; onSelect: (type: MealType) => void }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const Icon = MEAL_ICONS[mealType];
  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Logging for ${formatMealType(mealType)}. Change meal`}
        className="fw-press inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-primary-700 px-4 text-[15px] font-bold text-white transition-colors hover:bg-primary-800"
      >
        <Icon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
        {formatMealType(mealType)}
        <ChevronDown className="size-4" strokeWidth={2.4} aria-hidden="true" />
      </button>
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        anchor={anchor}
        align="end"
        eyebrow="Log a meal"
        title="Logging for"
        closeLabel="Close meal picker"
      >
        <div role="radiogroup" aria-label="Meal" className="grid grid-cols-2 gap-2">
          {MEAL_TYPES.map((type) => {
            const TypeIcon = MEAL_ICONS[type];
            const on = type === mealType;
            return (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  onSelect(type);
                  setOpen(false);
                }}
                className={cn(
                  "fw-press inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-3 text-[15px] font-bold transition-colors",
                  on ? "bg-primary-700 text-white" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
                )}
              >
                <TypeIcon className="size-4" strokeWidth={2} aria-hidden="true" />
                {formatMealType(type)}
              </button>
            );
          })}
        </div>
      </ResponsiveSheet>
    </>
  );
}
