"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { MealGoalImpact } from "@/lib/goal-context";

const CONFIDENCE_LABEL: Record<MealGoalImpact["confidence"], string> = {
  exact: "Exact match",
  database: "Database estimate",
  estimate: "Estimate",
  manual: "Manual entry",
};

/**
 * The note left after a log: what was logged, what is left, and how sure the numbers are.
 * Confidence is words, not colour: lemon means carbs, so an estimate is not tinted.
 */
export function GoalImpactCard({
  impact,
  text,
  onDismiss,
}: {
  impact: MealGoalImpact | null;
  text: string;
  onDismiss: () => void;
}) {
  return (
    <section aria-label="Logged" className="rounded-card border border-hairline bg-surface p-4 shadow-e2">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white">
          <Check className="size-4" strokeWidth={2.6} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug text-ink" role="status">
            {text}
          </p>
          {impact && (
            <>
              {/* One string: "Goal impact · <confidence>" is read as a single label. */}
              <p className={cn("mt-1 type-eyebrow leading-4", impact.confidence === "estimate" || impact.confidence === "manual" ? "text-ink-muted" : "text-primary-700")}>
                Goal impact · {CONFIDENCE_LABEL[impact.confidence]}
              </p>
              <p className="mt-2 text-sm text-ink-muted">
                <b className="type-figure text-[20px] font-normal text-ink">{Math.max(0, impact.caloriesLeft).toLocaleString()}</b> kcal ·{" "}
                <b className="type-figure text-[20px] font-normal text-ink">{Math.max(0, impact.proteinLeft)}g</b> protein left
              </p>
              <p className="mt-1 text-sm leading-normal text-ink-muted">{impact.nextAction}</p>
            </>
          )}
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={onDismiss}
          className="fw-press inline-flex min-h-11 items-center rounded-full px-4 text-[14px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
        >
          Done
        </button>
      </div>
    </section>
  );
}
