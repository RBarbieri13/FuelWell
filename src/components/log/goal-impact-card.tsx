"use client";

import { toneStyles, type Tone } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import type { MealGoalImpact } from "@/lib/goal-context";

const CONFIDENCE_LABEL: Record<MealGoalImpact["confidence"], string> = {
  exact: "Exact match",
  database: "Database estimate",
  estimate: "Estimate",
  manual: "Manual entry",
};

/**
 * How trustworthy the macros behind this impact are. Estimates and manual
 * entries take a different tone from database matches so a soft number never
 * reads with the same authority as a verified one.
 */
const CONFIDENCE_TONE: Record<MealGoalImpact["confidence"], Tone> = {
  exact: "primary",
  database: "primary",
  estimate: "lemon",
  manual: "neutral",
};

export function GoalImpactCard({ impact }: { impact: MealGoalImpact }) {
  const tone = toneStyles[CONFIDENCE_TONE[impact.confidence]];

  return (
    <div className="rounded-inner bg-surface p-4 ring-1 ring-inset ring-hairline">
      {/* Kept as one string in one element: "Goal impact · <confidence>"
          is a single label, and splitting it into a heading plus a chip
          both loses the separator and breaks the shipped assertions that
          read this line verbatim. */}
      <p
        className={cn(
          // Plain flow rather than a flex row: the label is normal text, so
          // it wraps instead of overflowing a 320px column.
          "type-eyebrow leading-4",
          tone.text
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "mr-1.5 inline-block size-1.5 rounded-full align-middle",
            tone.dot
          )}
        />
        Goal impact · {CONFIDENCE_LABEL[impact.confidence]}
      </p>
      <p className="mt-2 text-[15px] font-semibold leading-snug text-ink">
        {impact.headline}
      </p>
      <p className="mt-1 text-sm leading-normal text-ink-muted">
        {impact.nextAction}
      </p>
      <p className="mt-3 border-t border-hairline-soft pt-2 text-xs leading-5 text-ink-muted">
        {impact.sourceNote}
      </p>
    </div>
  );
}
