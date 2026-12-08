"use client";

import { useEffect, useRef, useState } from "react";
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
  /** "md" draws 36px buttons (RCP `.stepper`); "sm" 32px. Both keep 44px touch targets.
   *  "lg" is the TDY-09 weight card: 52px buttons either side of a 44px serif figure. */
  size?: "md" | "sm" | "lg";
  /** One muted line under the value, "lg" only (e.g. "Last weigh-in 181.0 lb · Thu"). */
  caption?: React.ReactNode;
  /** Puts minus and plus in the Tab order too; off by default, where the spinbutton's arrow keys step. */
  tabbableButtons?: boolean;
  /** Tapping the figure (or Enter on it) turns it into a number field, so a big change is typed, not stepped. */
  typed?: boolean;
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
  caption,
  typed = false,
  className,
}: StepperProps) {
  const large = size === "lg";
  const [draft, setDraft] = useState<string | null>(null);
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
          "fw-press relative flex shrink-0 touch-manipulation items-center justify-center rounded-full bg-surface text-ink after:absolute after:content-[''] hover:bg-primary-50 disabled:pointer-events-none disabled:text-ink-faint disabled:shadow-none",
          large
            ? "size-13 text-primary-800 ring-1 ring-inset ring-hairline-strong disabled:ring-hairline"
            : cn("shadow-segment", size === "md" ? "size-9 after:-inset-1" : "size-8 after:-inset-1.5"),
        )}
      >
        <Icon aria-hidden="true" className={large ? "size-[22px]" : "size-4"} strokeWidth={large ? 2 : 2.4} />
      </button>
    );
  };

  const commitDraft = () => {
    if (draft === null) return;
    const parsed = Number(draft.replace(",", "."));
    setDraft(null);
    if (draft.trim() === "" || !Number.isFinite(parsed)) return;
    const next = clampStep(parsed, bounds);
    if (next !== value) onChange(next);
  };

  if (large && typed && draft !== null) {
    return (
      <div className={cn("flex w-full items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-3.5", className)}>
        <label className="flex min-w-0 flex-1 flex-col items-center">
          <span className="flex items-baseline gap-1">
            <input
              autoFocus
              type="text"
              inputMode={step < 1 ? "decimal" : "numeric"}
              enterKeyHint="done"
              aria-label={label}
              value={draft}
              onChange={(event) => setDraft(event.target.value.replace(/[^0-9.,]/g, ""))}
              onFocus={(event) => event.currentTarget.select()}
              onBlur={commitDraft}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitDraft();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  setDraft(null);
                }
              }}
              className="type-figure w-[5ch] min-w-0 rounded-inner bg-page px-1 text-center text-[44px] leading-none tracking-[-0.02em] text-ink tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary-700"
            />
            {unit && <span className="text-[15px] text-ink-muted">{unit}</span>}
          </span>
          {caption ? <span className="type-meta mt-1.5 text-center text-ink-muted">{caption}</span> : null}
        </label>
      </div>
    );
  }

  return (
    <div
      className={cn(
        large
          ? "flex w-full items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-3.5"
          : "inline-flex items-center gap-1 rounded-full bg-track p-1",
        disabled && "opacity-60",
        className,
      )}
    >
      {button(-1)}
      {typed && draft !== null ? (
        <input
          autoFocus
          type="text"
          inputMode={step < 1 ? "decimal" : "numeric"}
          enterKeyHint="done"
          aria-label={label}
          value={draft}
          onChange={(event) => setDraft(event.target.value.replace(/[^0-9.,]/g, ""))}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitDraft();
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setDraft(null);
            }
          }}
          className={cn(
            "type-figure min-h-9 w-[5ch] min-w-11 rounded-full bg-surface px-1 text-center text-ink tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary-700",
            size === "sm" && "text-lg",
          )}
        />
      ) : (
      <div
        role="spinbutton"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={spoken}
        aria-disabled={disabled || undefined}
        onClick={typed && !disabled ? () => setDraft(shown) : undefined}
        onKeyDown={(event) => {
          if (disabled) return;
          if (typed && event.key === "Enter") {
            event.preventDefault();
            setDraft(shown);
            return;
          }
          const next = stepForKey(event.key, value, bounds);
          if (next === null) return;
          event.preventDefault();
          if (next !== value) onChange(next);
        }}
        className={cn(
          "flex min-h-9 min-w-11 items-center justify-center rounded-full px-1 tabular-nums outline-offset-0",
          large && "min-w-0 flex-1 flex-col rounded-inner",
          typed && !disabled && "cursor-text",
        )}
      >
        <span className="flex items-baseline gap-1">
          <span
            className={cn(
              "type-figure text-ink",
              size === "sm" && "text-lg",
              large && "text-[44px] leading-none tracking-[-0.02em]",
            )}
          >
            {shown}
          </span>
          {unit && <span className={cn("font-semibold text-ink-muted", large ? "text-[15px] font-normal" : "text-xs")}>{unit}</span>}
        </span>
        {large && caption ? <span className="type-meta mt-1.5 text-center text-ink-muted">{caption}</span> : null}
      </div>
      )}
      {button(1)}
    </div>
  );
}
