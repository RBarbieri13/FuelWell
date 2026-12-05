"use client";

import { useEffect, useRef } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { clampStep, formatStep, stepForKey } from "./stepper-logic";

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  /** Accessible name, e.g. "Servings". */
  label: string;
  min?: number;
  max?: number;
  step?: number;
  /** Shown after the number, e.g. "g" or "servings". */
  unit?: string;
  /** Holding minus or plus repeats the step. */
  repeat?: boolean;
  /** Overrides the spoken value, e.g. "2 servings". */
  valueText?: string;
  disabled?: boolean;
  /** "md" draws 36px buttons (RCP `.stepper`); "sm" 32px. Both keep 44px touch targets. */
  size?: "md" | "sm";
  /** Puts minus and plus in the Tab order too; off by default, where the spinbutton's arrow keys step. */
  tabbableButtons?: boolean;
  className?: string;
}

const REPEAT_DELAY = 400;
const REPEAT_EVERY = 90;

/**
 * Minus, value, plus pill (RCP `.stepper`). The value is a spinbutton:
 * arrows step, Page keys step ten, Home and End jump to the bounds.
 */
export function Stepper({
  value,
  onChange,
  label,
  min,
  max,
  step = 1,
  unit,
  repeat = false,
  valueText,
  disabled = false,
  size = "md",
  tabbableButtons = false,
  className,
}: StepperProps) {
  const bounds = { min, max, step };
  const latest = useRef(value);
  const timers = useRef<{ delay?: ReturnType<typeof setTimeout>; every?: ReturnType<typeof setInterval> }>({});
  const repeated = useRef(false);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  const stop = () => {
    clearTimeout(timers.current.delay);
    clearInterval(timers.current.every);
    timers.current = {};
  };

  useEffect(() => stop, []);

  const nudge = (direction: 1 | -1) => {
    const next = clampStep(latest.current + direction * step, bounds);
    if (next === latest.current) {
      stop();
      return;
    }
    latest.current = next;
    onChange(next);
  };

  const atMin = min !== undefined && value <= min;
  const atMax = max !== undefined && value >= max;
  const shown = formatStep(value, step);
  const spoken = valueText ?? (unit ? `${shown} ${unit}` : shown);

  const button = (direction: 1 | -1) => {
    const off = disabled || (direction === -1 ? atMin : atMax);
    const Icon = direction === 1 ? Plus : Minus;
    return (
      <button
        type="button"
        tabIndex={tabbableButtons ? undefined : -1}
        aria-label={`${direction === 1 ? "Increase" : "Decrease"} ${label}`}
        disabled={off}
        onClick={() => {
          if (repeated.current) {
            repeated.current = false;
            return;
          }
          nudge(direction);
        }}
        onPointerDown={() => {
          if (!repeat || off) return;
          repeated.current = false;
          stop();
          timers.current.delay = setTimeout(() => {
            repeated.current = true;
            nudge(direction);
            timers.current.every = setInterval(() => nudge(direction), REPEAT_EVERY);
          }, REPEAT_DELAY);
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(event) => repeat && event.preventDefault()}
        className={cn(
          "fw-press relative flex shrink-0 touch-manipulation items-center justify-center rounded-full bg-surface text-ink shadow-segment after:absolute after:content-[''] hover:bg-primary-50 disabled:pointer-events-none disabled:text-ink-faint disabled:shadow-none",
          size === "md" ? "size-9 after:-inset-1" : "size-8 after:-inset-1.5",
        )}
      >
        <Icon aria-hidden="true" className="size-4" strokeWidth={2.4} />
      </button>
    );
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-track p-1",
        disabled && "opacity-60",
        className,
      )}
    >
      {button(-1)}
      <div
        role="spinbutton"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={spoken}
        aria-disabled={disabled || undefined}
        onKeyDown={(event) => {
          if (disabled) return;
          const next = stepForKey(event.key, value, bounds);
          if (next === null) return;
          event.preventDefault();
          if (next !== value) onChange(next);
        }}
        className="flex min-h-9 min-w-11 items-center justify-center rounded-full px-1 tabular-nums outline-offset-0"
      >
        <span className="flex items-baseline gap-1">
          <span className={cn("type-figure text-ink", size === "sm" && "text-lg")}>{shown}</span>
          {unit && <span className="text-xs font-semibold text-ink-muted">{unit}</span>}
        </span>
      </div>
      {button(1)}
    </div>
  );
}
