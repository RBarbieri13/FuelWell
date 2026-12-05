"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

interface CalorieRingProps {
  consumed: number;
  target: number;
  emphasis?: "compact" | "normal" | "hero";
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * CSS handles the arc transitions, but the number count-up is driven from JS
 * and would otherwise ignore the user's motion preference entirely.
 */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false
  );
}

export function CalorieRing({ consumed, target, emphasis = "normal" }: CalorieRingProps) {
  const safeTarget = target > 0 ? target : 1;
  const remaining = Math.max(0, target - consumed);
  const progress = Math.min(consumed / safeTarget, 1);
  const isOver = consumed > target;
  const overBy = Math.max(0, Math.round(consumed - target));
  // Overage is drawn as its own arc on top of the completed ring, capped at one
  // extra lap so a wildly over day still reads rather than wrapping forever.
  const overProgress = Math.min(Math.max(consumed - target, 0) / safeTarget, 1);
  const hasIntake = consumed > 0;

  const compact = emphasis === "compact";
  const hero = emphasis === "hero";
  // README 8.7: r=60 in a 140 box, 13px stroke, at every size.
  const radius = 60;
  const center = 70;
  const strokeWidth = 13;
  const circumference = 2 * Math.PI * radius;

  const reducedMotion = usePrefersReducedMotion();

  const [animatedProgress, setAnimatedProgress] = useState(0);
  useEffect(() => {
    const timer = setTimeout(
      () => setAnimatedProgress(progress),
      reducedMotion ? 0 : 100
    );
    return () => clearTimeout(timer);
  }, [progress, reducedMotion]);

  // The overage arc lands after the base ring so the eye reads "filled, then
  // went past" rather than two arcs racing each other.
  const [animatedOverProgress, setAnimatedOverProgress] = useState(0);
  useEffect(() => {
    const timer = setTimeout(
      () => setAnimatedOverProgress(overProgress),
      reducedMotion ? 0 : 320
    );
    return () => clearTimeout(timer);
  }, [overProgress, reducedMotion]);

  const primaryValue = isOver ? overBy : remaining;

  const [displayValue, setDisplayValue] = useState(0);
  useEffect(() => {
    const end = primaryValue;

    if (reducedMotion) {
      const immediate = setTimeout(() => setDisplayValue(end), 0);
      return () => clearTimeout(immediate);
    }

    const duration = 800;
    const start = performance.now();

    function tick(now: number) {
      const elapsed = now - start;
      const t = Math.max(0, Math.min(elapsed / duration, 1));
      // ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(Math.round(eased * end));
      if (t < 1) requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
    // rAF can be throttled to a standstill (backgrounded tab, embedded webview);
    // pin the terminal value so the headline number is never left mid-count.
    const settle = setTimeout(() => setDisplayValue(end), duration + 150);
    return () => clearTimeout(settle);
  }, [primaryValue, reducedMotion]);

  // Uncapped so an over day reads as over instead of silently pinning at 100%.
  const percent = Math.round((consumed / safeTarget) * 100);

  const arcTransition = reducedMotion
    ? undefined
    : "stroke-dashoffset 600ms var(--ease-out-soft)";

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center ${
        compact ? "size-28 md:size-33" : hero ? "size-72 sm:size-84" : "size-60"
      }`}
      role="img"
      aria-label={
        hasIntake
          ? `${consumed.toLocaleString()} of ${target.toLocaleString()} calories consumed, ${percent}% of target, ${
              isOver
                ? `${overBy.toLocaleString()} over target`
                : `${remaining.toLocaleString()} remaining`
            }`
          : `No calories logged yet today. Target ${target.toLocaleString()} calories.`
      }
    >
      <svg viewBox="0 0 140 140" className="size-full -rotate-90">
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          className="stroke-track"
          strokeWidth={strokeWidth}
          strokeDasharray={hasIntake ? undefined : `${strokeWidth * 0.5} ${strokeWidth * 0.75}`}
        />

        {hasIntake && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--color-primary-500)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - animatedProgress)}
            style={{ transition: arcTransition }}
          />
        )}

        {isOver && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--color-accent-400)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - animatedOverProgress)}
            style={{ transition: arcTransition }}
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
        <span
          className={`type-hero-figure ${hero ? "text-6xl" : compact ? "" : "text-5xl"} ${
            hasIntake ? (isOver ? "text-accent-700" : "text-ink") : "text-ink-muted"
          }`}
        >
          {displayValue.toLocaleString()}
        </span>
        <span
          className={`${compact ? "mt-1 text-[11px]" : "mt-2 text-sm"} font-semibold leading-none text-ink-muted`}
        >
          {isOver ? "kcal over" : "kcal left"}
        </span>
        {!compact && (
          <span className="mt-2 text-xs font-semibold text-ink-muted">
            {percent}% of target · {consumed.toLocaleString()} of {target.toLocaleString()} kcal
          </span>
        )}
      </div>
    </div>
  );
}
