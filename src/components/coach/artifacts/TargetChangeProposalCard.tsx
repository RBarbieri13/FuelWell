"use client";

import { ArrowRight, Check, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { MacroTargets } from "@/lib/fuelwell-data";
import type { ArtifactCardProps } from "./contract";

type TargetChangeProposalArtifact = {
  id: string;
  type: "target_change_proposal";
  currentTargets: MacroTargets;
  proposedTargets: MacroTargets;
  reason: string;
  evidence: string[];
};

const ROWS: Array<{ key: keyof MacroTargets; label: string; unit: string }> = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
];

export function TargetChangeProposalCard({
  artifact,
  onAction,
}: ArtifactCardProps<TargetChangeProposalArtifact>) {
  const rows = ROWS.map(({ key, label, unit }) => {
    const current = Math.round(artifact.currentTargets?.[key] ?? 0);
    const proposed = Math.round(artifact.proposedTargets?.[key] ?? 0);
    return { key, label, unit, current, proposed, delta: proposed - current };
  });

  const hasChange = rows.some((row) => row.delta !== 0);
  // A percentage scale only means something when every baseline is non-zero.
  // Otherwise the bars get dropped rather than drawn against an invented axis.
  const scalable = hasChange && rows.every((row) => row.current > 0);
  const maxShift = scalable
    ? Math.max(...rows.map((row) => Math.abs(row.delta) / row.current))
    : 0;
  const axisLabel = Math.max(Math.round(maxShift * 100), 1);

  // High-impact change waiting on the user's answer: the coral confirm-card
  // edge (README 8.9), so data-own-edge keeps the artifact scope off it.
  return (
    <div
      data-own-edge
      className="max-w-full rounded-card border border-accent-200 bg-surface p-3.5"
    >
      <div className="type-eyebrow tracking-[0.14em] text-accent-700">Target change proposal</div>
      <p className="type-card-title mt-1.5 text-[19px] text-ink [overflow-wrap:anywhere]">
        {artifact.reason}
      </p>

      <ul className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
        <li className="flex items-center justify-between gap-2 bg-page px-3.5 py-2 text-xs font-semibold text-ink-muted">
          <div>Target</div>
          <div>Current → Proposed</div>
        </li>
        {rows.map((row) => {
          const shift = scalable ? Math.abs(row.delta) / row.current : 0;
          // Half the track is the largest change in the set, so the four rows
          // are comparable to each other rather than each self-scaled.
          const width = maxShift > 0 ? (shift / maxShift) * 50 : 0;
          const up = row.delta > 0;

          return (
            <li key={row.key} className="px-3.5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 text-sm font-semibold text-ink">{row.label}</div>
                <span
                  className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1"
                  role="img"
                  aria-label={`${row.label}: ${row.current} ${row.unit} now, ${row.proposed} ${row.unit} proposed`}
                >
                  <span className="text-sm text-ink-muted">{row.current}</span>
                  <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 self-center text-ink-muted" />
                  <span className="type-figure text-[19px] text-ink">{row.proposed}</span>
                  <span className="text-xs text-ink-muted">{row.unit}</span>
                  {row.delta !== 0 && (
                    <Badge variant={up ? "success" : "error"} size="sm">
                      {up ? "+" : "−"}
                      {Math.abs(row.delta)}
                    </Badge>
                  )}
                </span>
              </div>

              {scalable && (
                <div
                  aria-hidden="true"
                  className="relative mt-2 h-2 w-full rounded-full bg-track"
                >
                  <span className="absolute -inset-y-0.5 left-1/2 w-px -translate-x-1/2 bg-ink-subtle" />
                  {row.delta !== 0 && (
                    <span
                      className="absolute inset-y-0 rounded-full transition-[width] duration-600 ease-out-soft"
                      style={{
                        width: `${width}%`,
                        left: up ? "50%" : `${50 - width}%`,
                        backgroundColor: up
                          ? "var(--color-primary-500)"
                          : "var(--color-accent-400)",
                      }}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
        {scalable && (
          <li className="flex items-center justify-between gap-2 bg-page px-3.5 py-2 text-xs font-semibold text-ink-muted">
            <span>−{axisLabel}%</span>
            <span>No change</span>
            <span>+{axisLabel}%</span>
          </li>
        )}
      </ul>

      {artifact.evidence.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {artifact.evidence.map((item) => (
            <li
              key={item}
              className="flex gap-2 text-[13px] leading-normal text-ink-muted"
            >
              <span
                aria-hidden="true"
                className="mt-2 size-1.5 shrink-0 rounded-full bg-ink-subtle"
              />
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="fw-artifact-actions mt-4 grid grid-cols-2 gap-2">
        <Button
          type="button"
          size="md"
          onClick={() =>
            onAction({
              kind: "invoke_tool",
              name: "update_goal_plan",
              input: {
                target_calories: artifact.proposedTargets.calories,
                target_protein: artifact.proposedTargets.protein,
                target_carbs: artifact.proposedTargets.carbs,
                target_fat: artifact.proposedTargets.fat,
                goal_reason: artifact.reason,
              },
            })
          }
        >
          <Check className="size-3.5" strokeWidth={2.4} />
          Accept
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() =>
            onAction({
              kind: "send_message",
              text: "Decline that target change proposal. Keep my current targets.",
            })
          }
        >
          <X className="size-3.5" strokeWidth={2.4} />
          Decline
        </Button>
      </div>
    </div>
  );
}
