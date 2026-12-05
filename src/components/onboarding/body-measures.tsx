"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { UnitSystem } from "@/components/settings/use-units";
import {
  BODY_START,
  formatHeight,
  formatWeight,
  heightCmFromInches,
  heightParts,
  inchesFromCm,
  poundsFromKg,
  stepHeight,
  stepWeight,
  weightKgFromPounds,
} from "@/components/onboarding/body-units";
import { combineHeightParts } from "@/lib/profile-preferences";
import { cn } from "@/lib/utils/cn";

type Value = number | "";
type Setter = (next: Value | ((previous: Value) => Value)) => void;

/**
 * Height and weight for setup (SHL-05): a card each with − and + either side
 * of a figure you can also type into, the other system shown small, and a
 * ruler under the height. Nothing is filled in until the person acts.
 */
export function BodyMeasures({
  units,
  heightIn,
  weightLb,
  onHeight,
  onWeight,
}: {
  units: UnitSystem;
  heightIn: Value;
  weightLb: Value;
  onHeight: Setter;
  onWeight: Setter;
}) {
  const other: UnitSystem = units === "metric" ? "imperial" : "metric";
  const parts = heightIn === "" ? null : heightParts(heightIn);

  return (
    <div className="space-y-3">
      <MeasureCard
        title="Height"
        other={formatHeight(heightIn, other)}
        onStep={(direction) => onHeight((previous) => stepHeight(previous, units, direction))}
        footer={
          <Ruler
            center={heightIn === "" ? (units === "metric" ? BODY_START.heightCm : BODY_START.heightIn) : units === "metric" ? heightCmFromInches(heightIn) : Math.round(heightIn)}
            units={units}
          />
        }
      >
        {units === "metric" ? (
          <Figure
            label="Height (cm)"
            unit="cm"
            value={heightIn === "" ? "" : heightCmFromInches(heightIn)}
            placeholder={String(BODY_START.heightCm)}
            onValue={(cm) => onHeight(cm === "" ? "" : inchesFromCm(cm))}
          />
        ) : (
          <span className="flex items-baseline gap-2">
            <Figure
              label="Height (ft)"
              unit="ft"
              value={parts ? parts.feet : ""}
              placeholder="5"
              onValue={(feet) => onHeight(combineHeightParts(feet, parts ? parts.inches : 0))}
            />
            <Figure
              label="Height (in)"
              unit="in"
              value={parts ? parts.inches : ""}
              placeholder="7"
              onValue={(inches) => onHeight(combineHeightParts(parts ? parts.feet : 5, inches))}
            />
          </span>
        )}
      </MeasureCard>

      <MeasureCard
        title="Weight"
        other={formatWeight(weightLb, other)}
        onStep={(direction) => onWeight((previous) => stepWeight(previous, units, direction))}
        footer={
          <p className="mt-3 text-center text-[13px] leading-snug text-ink-muted">
            Tap the number to type it. Hold a button to move faster.
          </p>
        }
      >
        {units === "metric" ? (
          <Figure
            label="Weight (kg)"
            unit="kg"
            value={weightLb === "" ? "" : weightKgFromPounds(weightLb)}
            placeholder={String(BODY_START.weightKg)}
            onValue={(kg) => onWeight(kg === "" ? "" : poundsFromKg(kg))}
          />
        ) : (
          <Figure
            label="Weight (lb)"
            unit="lb"
            value={weightLb === "" ? "" : Math.round(weightLb)}
            placeholder={String(BODY_START.weightLb)}
            onValue={(pounds) => onWeight(pounds)}
          />
        )}
      </MeasureCard>
    </div>
  );
}

function MeasureCard({
  title,
  other,
  onStep,
  footer,
  children,
}: {
  title: string;
  other: string;
  onStep: (direction: 1 | -1) => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="rounded-card border border-hairline bg-surface px-4 pb-4 pt-3.5 shadow-e2 sm:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-sans text-[15px] font-semibold text-ink">{title}</h2>
        {other && <p className="text-[13px] text-ink-muted">{other}</p>}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <StepButton label={`Less ${title.toLowerCase()}`} direction={-1} onStep={onStep} />
        <div className="flex min-w-0 flex-1 justify-center">{children}</div>
        <StepButton label={`More ${title.toLowerCase()}`} direction={1} onStep={onStep} />
      </div>
      {footer}
    </section>
  );
}

/**
 * A press steps once; holding repeats after a short wait. The click that ends
 * a hold is swallowed so a hold never adds one extra step.
 */
function StepButton({ label, direction, onStep }: { label: string; direction: 1 | -1; onStep: (direction: 1 | -1) => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeated = useRef(false);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const repeat = (delay: number) => {
    timer.current = setTimeout(() => {
      repeated.current = true;
      onStep(direction);
      repeat(70);
    }, delay);
  };

  const Icon = direction === 1 ? Plus : Minus;
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={() => {
        repeated.current = false;
        stop();
        repeat(450);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => {
        if (repeated.current) {
          repeated.current = false;
          return;
        }
        onStep(direction);
      }}
      className="fw-press flex size-12 shrink-0 touch-manipulation select-none items-center justify-center rounded-full border border-hairline-strong bg-surface text-primary-800 transition-colors hover:bg-primary-50"
    >
      <Icon aria-hidden="true" className="size-5" strokeWidth={2.2} />
    </button>
  );
}

/** The big figure. It is a real input, so it can be typed into or cleared. */
function Figure({
  label,
  unit,
  value,
  placeholder,
  onValue,
}: {
  label: string;
  unit: string;
  value: Value;
  placeholder: string;
  onValue: (value: Value) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="flex min-w-0 items-baseline gap-1">
      <input
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        value={draft ?? (value === "" ? "" : String(value))}
        placeholder={placeholder}
        onFocus={(event) => {
          setDraft(value === "" ? "" : String(value));
          event.currentTarget.select();
        }}
        onBlur={() => setDraft(null)}
        onChange={(event) => {
          const text = event.target.value.replace(",", ".");
          setDraft(text);
          if (text.trim() === "") return onValue("");
          const number = Number(text);
          if (Number.isFinite(number) && number >= 0) onValue(number);
        }}
        className={cn(
          "type-figure min-w-[2ch] rounded-md bg-transparent text-center text-[44px] leading-none text-ink outline-none [field-sizing:content]",
          "placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-primary-300",
        )}
      />
      <span aria-hidden="true" className="text-[15px] text-ink-muted">{unit}</span>
    </label>
  );
}

/** A ruler around the current height: a tick per cm or inch, a long one every 5. */
function Ruler({ center, units }: { center: number; units: UnitSystem }) {
  const span = 15;
  const ticks = Array.from({ length: span * 2 + 1 }, (_, index) => center - span + index);
  const name = (value: number) => {
    if (units === "metric") return String(value);
    const parts = heightParts(value);
    return `${parts.feet}′${parts.inches}″`;
  };
  return (
    <div aria-hidden="true" className="mt-4">
      <div className="flex h-7 items-end justify-between">
        {ticks.map((tick) => (
          <span
            key={tick}
            className={cn(
              "w-0.5 rounded-full",
              tick === center ? "h-7 bg-primary-700" : tick % 5 === 0 ? "h-5 bg-hairline-strong" : "h-3 bg-hairline-strong",
            )}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-ink-muted">
        <span>{name(center - span)}</span>
        <span>{name(center)}</span>
        <span>{name(center + span)}</span>
      </div>
    </div>
  );
}
