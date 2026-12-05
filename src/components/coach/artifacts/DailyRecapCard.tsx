"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProgressMeter } from "@/components/ui/progress-meter";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type Macros = { calories: number; protein: number; carbs: number; fat: number };

type DailyRecapArtifact = ArtifactSpec & {
  totals: Macros;
  targets: Macros;
  mealCount: number;
  workoutCount: number;
  highlights: string[];
  nextMove: string;
};

const BARS: Array<{ key: keyof Macros; label: string; color: string; unit: string }> = [
  { key: "calories", label: "Calories", color: "var(--color-macro-calories)", unit: "kcal" },
  { key: "protein", label: "Protein", color: "var(--color-macro-protein)", unit: "g" },
  { key: "carbs", label: "Carbs", color: "var(--color-macro-carbs)", unit: "g" },
  { key: "fat", label: "Fat", color: "var(--color-macro-fat)", unit: "g" },
];

function formatValue(value: number, unit: string): string {
  return unit === "kcal" ? `${Math.round(value)}` : `${Math.round(value * 10) / 10}`;
}

export function DailyRecapCard({ artifact, onAction }: ArtifactCardProps<DailyRecapArtifact>) {
  const totals = artifact.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const targets = artifact.targets ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const highlights = artifact.highlights ?? [];

  return (
    <Card padding="sm">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h3 className="type-card-title min-w-0 text-ink">Daily recap</h3>
        <Badge variant="neutral" size="sm" className="shrink-0">
          {`${artifact.mealCount ?? 0} meals · ${artifact.workoutCount ?? 0} workouts`}
        </Badge>
      </div>

      {/* One tile groups the four meters into a comparison table so the
          percentage column reads as a shared axis. */}
      <div className="mt-3 rounded-inner bg-page p-3">
        <div className="flex items-baseline justify-between gap-2 text-xs font-semibold text-ink-muted">
          <span className="min-w-0 truncate">Logged vs target</span>
          <span className="shrink-0">% of target</span>
        </div>

        <div className="mt-2.5 space-y-3">
          {BARS.map(({ key, label, color, unit }) => {
            const value = totals[key];
            const target = targets[key];
            const over = target > 0 && value > target;
            const pct = target > 0 ? Math.round((value / target) * 100) : null;
            return (
              <div key={key}>
                {/* Wraps the figures under the label when the row is too narrow (320px)
                    rather than cutting the label to "Calor…". */}
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[13px]">
                  <span className="min-w-0 font-bold text-ink">{label}</span>
                  <span className="ml-auto flex shrink-0 items-baseline gap-2">
                    <span className={over ? "font-bold text-accent-700" : "text-ink-muted"}>
                      {`${formatValue(value, unit)}/${formatValue(target, unit)} ${unit}`}
                    </span>
                    {/* Fixed-width percentage column keeps the four figures in
                        one vertical line instead of ragging with the values. */}
                    <span
                      className={
                        over
                          ? "w-10 text-right text-xs font-bold text-accent-700"
                          : "w-10 text-right text-xs font-bold text-ink"
                      }
                    >
                      {pct === null ? "—" : `${pct}%`}
                    </span>
                  </span>
                </div>
                <ProgressMeter
                  className="mt-1.5"
                  size="sm"
                  value={value}
                  target={target}
                  color={color}
                  label={`${label}: ${formatValue(value, unit)} of ${formatValue(target, unit)} ${unit}${over ? ", over target" : ""}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {highlights.length > 0 && (
        <ul className="mt-3 space-y-2">
          {highlights.map((h, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-normal text-ink-muted">
              <Sparkles
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-primary-700"
                strokeWidth={2}
              />
              <span className="min-w-0">{h}</span>
            </li>
          ))}
        </ul>
      )}

      {artifact.nextMove && (
        <button
          type="button"
          aria-label="Ask the coach about this next move"
          onClick={() => onAction({ kind: "send_message", text: artifact.nextMove })}
          className="fw-press mt-3 flex min-h-11 w-full items-center justify-between gap-3 rounded-inner bg-page px-3.5 py-3 text-left transition-colors hover:bg-mint-block"
        >
          <span className="min-w-0">
            <span className="type-eyebrow block text-primary-700">Next move</span>
            <span className="mt-1 block text-[15px] font-semibold leading-snug text-ink">
              {artifact.nextMove}
            </span>
          </span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-primary-700" strokeWidth={2.25} />
        </button>
      )}
    </Card>
  );
}
