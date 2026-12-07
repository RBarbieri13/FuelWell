"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Stepper } from "@/components/patterns/stepper";
import { useUndoToast } from "@/components/ui/toast";
import { useUnits } from "@/components/settings/use-units";
import { addBodyLogEntry, clearBodyLogWeight, getBodyLogSnapshot } from "@/lib/use-body-log";
import { addDays } from "@/lib/nutrition-week";
import { formatWeekday } from "@/lib/calendar-day";
import { LB_PER_KG, weightUnitFor, type WeightPoint, type WeightUnit } from "@/lib/progress-view";

const LIMITS: Record<WeightUnit, { min: number; max: number }> = {
  lb: { min: 60, max: 1000 },
  kg: { min: 27, max: 454 },
};

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

export interface LogWeightSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  /** The last weigh-in, for the prefill and the caption under the figure. */
  last: WeightPoint | null;
  /** Used when there is no weigh-in yet, e.g. the weight from setup. */
  fallbackLb?: number | null;
  /** `last` is the labelled sample history, not a weigh-in of the user's. */
  sample?: boolean;
  onSaved?: (point: WeightPoint) => void;
}

/**
 * TDY-09: one weight for today or yesterday, stepped in 0.1 or typed after a
 * tap on the figure. Opens in the Settings unit. Saving shows the Undo toast,
 * which puts back that day's earlier weight, or clears it if there was none.
 * Shared by Today and Progress.
 */
export function LogWeightSheet({ open, onOpenChange, today, last, fallbackLb, sample = false, onSaved }: LogWeightSheetProps) {
  const { units } = useUnits();
  const preferred = weightUnitFor(units);
  const startLb = last?.lb ?? fallbackLb ?? 170;
  const startIn = (unit: WeightUnit) => round1(unit === "kg" ? startLb / LB_PER_KG : startLb);
  const [unit, setUnit] = useState<WeightUnit>(preferred);
  const [value, setValue] = useState(() => startIn(preferred));
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  const { showUndo, undoToast } = useUndoToast();
  const yesterday = addDays(today, -1);

  // Each opening starts from the latest weigh-in, not from what was typed last time.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setUnit(preferred);
      setValue(startIn(preferred));
      setDate(today);
      setError(null);
    }
  }

  const changeUnit = (next: WeightUnit) => {
    if (next === unit) return;
    setValue(round1(next === "kg" ? value / LB_PER_KG : value * LB_PER_KG));
    setUnit(next);
  };

  const lastText = last
    ? `${sample ? "Sample weigh-in" : "Last weigh-in"} ${(unit === "kg" ? last.lb / LB_PER_KG : last.lb).toFixed(1)} ${unit} · ${
        last.date === today ? "Today" : formatWeekday(last.date, "short")
      }`
    : fallbackLb
      ? "From your setup answers"
      : "No weigh-ins yet";

  const save = async () => {
    setSaving(true);
    setError(null);
    const day = date;
    const shown = `${value.toFixed(1)} ${unit}`;
    const previous = getBodyLogSnapshot().entries.find((entry) => entry.date === day)?.weightKg;
    const weightKg = Math.round((unit === "kg" ? value : value / LB_PER_KG) * 100) / 100;
    const result = await addBodyLogEntry({ date: day, weightKg });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved?.({ date: day, lb: weightKg * LB_PER_KG });
    onOpenChange(false);
    showUndo(`Weight logged · ${shown}`, () => {
      void (typeof previous === "number" ? addBodyLogEntry({ date: day, weightKg: previous }) : clearBodyLogWeight(day));
    });
  };

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        eyebrow="Body log"
        title="Log weight"
        foot={
          <>
            <Button variant="secondary" size="lg" className="shrink-0 px-6" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button size="lg" className="min-w-0 flex-1" onClick={save} loading={saving}>
              <span className="truncate">
                Save {value.toFixed(1)} {unit}
              </span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Stepper
            size="lg"
            typed
            label="Weight"
            value={value}
            onChange={setValue}
            step={0.1}
            min={LIMITS[unit].min}
            max={LIMITS[unit].max}
            unit={unit}
            repeat
            tabbableButtons
            caption={lastText}
          />
          <p className="-mt-2 text-center text-[12px] text-ink-muted">Tap the number to type it.</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2" role="group" aria-label="Day">
              <Chip selected={date === today} onClick={() => setDate(today)}>
                Today
              </Chip>
              <Chip selected={date === yesterday} onClick={() => setDate(yesterday)}>
                Yesterday
              </Chip>
            </div>
            <SegmentedControl
              label="Unit"
              className="w-[132px]"
              value={unit}
              onValueChange={changeUnit}
              options={[
                { value: "lb", label: "lb" },
                { value: "kg", label: "kg" },
              ]}
            />
          </div>
          {error && (
            <p className="rounded-inner border border-rose-100 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
              {error}
            </p>
          )}
        </div>
      </Sheet>
      {undoToast}
    </>
  );
}
