"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Stepper } from "@/components/patterns/stepper";
import { addBodyLogEntry } from "@/lib/use-body-log";
import { addDays, weekdayShort } from "@/lib/nutrition-week";
import { LB_PER_KG, type WeightPoint } from "@/lib/progress-view";

type Unit = "lb" | "kg";

const LIMITS: Record<Unit, { min: number; max: number }> = {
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

/** TDY-09: one weight, stepped in 0.1, for today or yesterday. Shared by Today and Progress. */
export function LogWeightSheet({ open, onOpenChange, today, last, fallbackLb, sample = false, onSaved }: LogWeightSheetProps) {
  const startLb = round1(last?.lb ?? fallbackLb ?? 170);
  const [unit, setUnit] = useState<Unit>("lb");
  const [value, setValue] = useState(startLb);
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  const yesterday = addDays(today, -1);

  // Each opening starts from the latest weigh-in, not from what was typed last time.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setUnit("lb");
      setValue(startLb);
      setDate(today);
      setError(null);
    }
  }

  const changeUnit = (next: Unit) => {
    if (next === unit) return;
    setValue(round1(next === "kg" ? value / LB_PER_KG : value * LB_PER_KG));
    setUnit(next);
  };

  const lastText = last
    ? `${sample ? "Sample weigh-in" : "Last weigh-in"} ${(unit === "kg" ? last.lb / LB_PER_KG : last.lb).toFixed(1)} ${unit} · ${
        last.date === today ? "Today" : weekdayShort(last.date)
      }`
    : fallbackLb
      ? "From your setup answers"
      : "No weigh-ins yet";

  const save = async () => {
    setSaving(true);
    setError(null);
    const weightKg = Math.round((unit === "kg" ? value : value / LB_PER_KG) * 100) / 100;
    const result = await addBodyLogEntry({ date, weightKg });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved?.({ date, lb: weightKg * LB_PER_KG });
    onOpenChange(false);
  };

  return (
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
          <p className="rounded-inner border border-accent-200 bg-accent-50 px-3 py-2 text-sm text-accent-700" role="alert">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
