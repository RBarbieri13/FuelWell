"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/patterns/stepper";
import { useUndoToast } from "@/components/ui/toast";
import { SMALL_LINK } from "@/components/dashboard/next-step-mint";
import { cn } from "@/lib/utils/cn";
import { CM_PER_IN, formatSigned, lbIn, sparkline, waistIn, type BodyPoint, type WeightUnit } from "@/lib/progress-view";
import type { WaistEntry } from "@/lib/waist-log";
import { formatMonthDay } from "@/lib/calendar-day";

function Spark({ values, label }: { values: number[]; label: string }) {
  const points = sparkline(values, 140, 36, 3);
  if (points.length === 0) return <div className="h-9" />;
  const end = points[points.length - 1];
  return (
    <div role="img" aria-label={label} className="relative mt-3 h-9">
      <svg viewBox="0 0 140 36" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        {points.length > 1 ? (
          <polyline
            points={points.map((point) => `${point.x},${point.y}`).join(" ")}
            fill="none"
            className="stroke-primary-950"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : (
          <line x1="0" x2="140" y1="36" y2="36" className="stroke-hairline" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      <span
        aria-hidden="true"
        className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-950"
        style={{ left: `${(end.x / 140) * 100}%`, top: `${(end.y / 36) * 100}%` }}
      />
    </div>
  );
}

function Tile({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col rounded-card border border-hairline bg-surface p-3.5 md:p-4">
      <h3 className="font-sans text-[13px] font-semibold text-ink-muted">{title}</h3>
      {children}
    </div>
  );
}

function Figure({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="mt-1.5 flex items-baseline gap-1">
      <span className="type-figure text-[24px] text-ink">{value}</span>
      <span className="text-[12px] text-ink-muted">{unit}</span>
    </p>
  );
}

/** TDY-10: weight, water, mood and waist over the range, as four small tiles. */
export function BodyTiles({
  rangeLabel,
  weights,
  water,
  mood,
  waist,
  today,
  unit,
  units,
  onSaveWaist,
  onRestoreWaist,
  className,
}: {
  rangeLabel: string;
  weights: BodyPoint[];
  water: BodyPoint[];
  mood: BodyPoint[];
  waist: WaistEntry[];
  today: string;
  /** Weight unit from Settings. */
  unit: WeightUnit;
  /** Unit system from Settings, for the waist. */
  units: "metric" | "imperial";
  onSaveWaist: (entry: WaistEntry) => boolean;
  onRestoreWaist: (entries: WaistEntry[]) => boolean;
  className?: string;
}) {
  const [waistOpen, setWaistOpen] = useState(false);
  const { showUndo, undoToast } = useUndoToast();
  const plural = (count: number) => `${count} ${count === 1 ? "entry" : "entries"}`;
  const lastWeight = weights.at(-1);
  const waterToday = water.find((point) => point.date === today);
  const waterAvg = water.length ? water.reduce((sum, point) => sum + point.value, 0) / water.length : 0;
  const lastMood = mood.at(-1);
  const lastWaist = waist.at(-1);

  return (
    <section aria-labelledby="progress-body-heading" className={cn("min-w-0", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="progress-body-heading" className="type-eyebrow text-primary-700">
          Body
        </h2>
        <p className="text-[13px] text-ink-muted">{rangeLabel}</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Tile title="Weight">
          {lastWeight ? (
            <>
              <Figure value={lbIn(unit, lastWeight.value).toFixed(1)} unit={unit} />
              <Spark values={weights.map((point) => point.value)} label={`Weight over ${plural(weights.length)}`} />
              <p className="mt-2 text-[12px] text-ink-muted">
                <span className="font-bold text-ink">{formatSigned(lbIn(unit, lastWeight.value - weights[0].value))} {unit}</span> · {plural(weights.length)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[13px] text-ink-muted">No weigh-ins yet</p>
          )}
        </Tile>
        <Tile title="Water">
          {water.length ? (
            <>
              <Figure
                value={(waterToday?.value ?? water.at(-1)!.value).toFixed(1)}
                unit={waterToday ? "L today" : `L on ${formatMonthDay(water.at(-1)!.date)}`}
              />
              <Spark values={water.map((point) => point.value)} label={`Water over ${plural(water.length)}`} />
              <p className="mt-2 text-[12px] text-ink-muted">
                Avg <span className="font-bold text-ink">{waterAvg.toFixed(1)} L</span> · {plural(water.length)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[13px] text-ink-muted">Log water with Coach</p>
          )}
        </Tile>
        <Tile title="Mood">
          {lastMood ? (
            <>
              <Figure value={String(lastMood.value)} unit="of 5" />
              <Spark values={mood.map((point) => point.value)} label={`Mood over ${plural(mood.length)}`} />
              <p className="mt-2 text-[12px] text-ink-muted">
                {mood.length === 1 ? "1 entry so far" : plural(mood.length)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[13px] text-ink-muted">Log mood with Coach</p>
          )}
        </Tile>
        {lastWaist ? (
          <Tile title="Waist">
            <Figure value={waistIn(units, lastWaist.cm).value.toFixed(1)} unit={waistIn(units, lastWaist.cm).unit} />
            <Spark values={waist.map((entry) => entry.cm)} label={`Waist over ${plural(waist.length)}`} />
            <button type="button" onClick={() => setWaistOpen(true)} aria-haspopup="dialog" className={cn(SMALL_LINK, "mt-2 self-start")}>
              Update
            </button>
          </Tile>
        ) : (
          <div className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-card border border-dashed border-mint-line p-3.5 text-center">
            <h3 className="font-sans text-[15px] font-semibold text-ink">Waist</h3>
            <p className="text-[13px] text-ink-muted">Not tracked yet</p>
            <button type="button" onClick={() => setWaistOpen(true)} aria-haspopup="dialog" aria-label="Add a waist measurement" className={cn(SMALL_LINK, "mt-1.5")}>
              <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.6} />
              Add
            </button>
          </div>
        )}
      </div>
      <WaistSheet
        open={waistOpen}
        onOpenChange={setWaistOpen}
        metric={units === "metric"}
        startCm={lastWaist?.cm ?? 34 * CM_PER_IN}
        onSave={(cm) => {
          const before = waist;
          if (!onSaveWaist({ date: today, cm })) return false;
          const shown = waistIn(units, cm);
          showUndo(`Waist logged · ${shown.value.toFixed(1)} ${shown.unit}`, () => {
            onRestoreWaist(before);
          });
          return true;
        }}
      />
      {undoToast}
    </section>
  );
}

function WaistSheet({
  open,
  onOpenChange,
  metric,
  startCm,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  metric: boolean;
  startCm: number;
  /** Saves centimetres; false when the device would not store it. */
  onSave: (cm: number) => boolean;
}) {
  const startIn = metric ? Math.round(startCm * 2) / 2 : Math.round((startCm / CM_PER_IN) * 2) / 2;
  const [value, setValue] = useState(startIn);
  const [wasOpen, setWasOpen] = useState(open);
  const [error, setError] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValue(startIn);
      setError(false);
    }
  }
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Body log"
      title="Log waist"
      description="Kept on this device only."
      foot={
        <>
          <Button variant="secondary" size="lg" className="shrink-0 px-6" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            size="lg"
            className="min-w-0 flex-1"
            onClick={() => {
              if (onSave(Math.round((metric ? value : value * CM_PER_IN) * 10) / 10)) onOpenChange(false);
              else setError(true);
            }}
          >
            Save {value.toFixed(1)} {metric ? "cm" : "in"}
          </Button>
        </>
      }
    >
      <Stepper
        size="lg"
        typed
        label="Waist"
        value={value}
        onChange={setValue}
        step={0.5}
        min={metric ? 30 : 12}
        max={metric ? 250 : 98}
        unit={metric ? "cm" : "in"}
        repeat
        tabbableButtons
        caption="Measure at the navel, relaxed"
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          This device would not save it. Check that storage is allowed and try again.
        </p>
      )}
    </Sheet>
  );
}
