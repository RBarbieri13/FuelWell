"use client";

import { ArrowRight, Check, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MacroTargets } from "@/lib/fuelwell-data";
import type { ArtifactCardProps } from "./contract";
import { CoachCard, MACRO_COLOR } from "./card-family";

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

  return (
    <CoachCard
      icon={Target}
      tone="confirm"
      eyebrow="Needs your OK"
      title={artifact.reason}
      label="Target change proposal"
      actions={
        <div className="fw-artifact-actions grid w-full grid-cols-2 gap-2">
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
            onClick={() => onAction({ kind: "send_message", text: "Keep my current targets. Do not change them." })}
          >
            Keep current
          </Button>
        </div>
      }
    >
      <ul className="divide-y divide-hairline-soft rounded-inner bg-page">
        {rows.map((row) => {
          const shift = scalable ? Math.abs(row.delta) / row.current : 0;
          // Half the track is the largest change in the set, so the four rows compare to each other.
          const width = maxShift > 0 ? (shift / maxShift) * 50 : 0;
          const up = row.delta > 0;
          return (
            <li key={row.key} className="px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: MACRO_COLOR[row.key] }} />
                  {row.label}
                </span>
                <span
                  className="ml-auto flex items-baseline gap-x-1.5"
                  role="img"
                  aria-label={`${row.label}: ${row.current} ${row.unit} now, ${row.proposed} ${row.unit} proposed`}
                >
                  <span className="text-sm text-ink-muted">{row.current.toLocaleString()}</span>
                  <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 self-center text-ink-muted" />
                  <span className="type-figure text-[19px] text-ink">{row.proposed.toLocaleString()}</span>
                  <span className="text-xs text-ink-muted">{row.unit}</span>
                  <span className="ml-1 min-w-12 self-center rounded-full bg-surface px-2 py-0.5 text-center text-xs font-bold text-ink ring-1 ring-inset ring-hairline-strong">
                    {row.delta === 0 ? "Same" : `${up ? "+" : "−"}${Math.abs(row.delta).toLocaleString()}`}
                  </span>
                </span>
              </div>
              {scalable && (
                <div aria-hidden="true" className="relative mt-2 h-1.5 w-full rounded-full bg-track">
                  <span className="absolute -inset-y-0.5 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-ink-subtle" />
                  {row.delta !== 0 && (
                    <span
                      className="absolute inset-y-0 rounded-full"
                      style={{ width: `${width}%`, left: up ? "50%" : `${50 - width}%`, backgroundColor: MACRO_COLOR[row.key] }}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
        {scalable && (
          <li className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs text-ink-muted">
            <span>Lower</span>
            <span>No change</span>
            <span>Higher</span>
          </li>
        )}
      </ul>
      {artifact.evidence.length > 0 && (
        <ul className="mt-3 space-y-1 px-1">
          {artifact.evidence.map((item) => (
            <li key={item} className="text-[13px] leading-normal text-ink-muted">
              {item}
            </li>
          ))}
        </ul>
      )}
    </CoachCard>
  );
}
