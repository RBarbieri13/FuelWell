"use client";

import { Activity, Flag, Info } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils/cn";
import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { useUnits } from "@/components/settings/use-units";
import { LB_PER_KG, weightUnitFor, type WeightUnit } from "@/lib/progress-view";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardPill, CoachCard } from "./card-family";

type LoggedSet = { exercise: string; weightKg: number; reps: number };

/** Stored in kg; shown in the unit chosen in Settings, as every other weight is. */
export function setWeightLabel(weightKg: number, unit: WeightUnit) {
  return unit === "kg" ? `${Math.round(weightKg * 10) / 10} kg` : `${Math.round(weightKg * LB_PER_KG)} lb`;
}

type WorkoutSessionArtifact = ArtifactSpec & {
  sessionId: string;
  plan?: { focus: string; durationMin: number } | null;
  loggedSets: LoggedSet[];
  status: string;
};

export function WorkoutSessionCard({ artifact, onAction }: ArtifactCardProps<WorkoutSessionArtifact>) {
  const preview = usePreviewIdentity();
  const unit = weightUnitFor(useUnits().units);
  const sets = artifact.loggedSets ?? [];
  const planName = artifact.plan
    ? `${artifact.plan.focus.replace(/_/g, " ")} workout`
    : "Workout session";
  const isActive = artifact.status === "active";

  return (
    <CoachCard
      icon={Activity}
      eyebrow="Session"
      aside={isActive ? "Active" : artifact.status}
      title={<span className="capitalize">{planName}</span>}
      meta={sets.length > 0 ? `${sets.length} set${sets.length === 1 ? "" : "s"} logged` : undefined}
      label={`Workout session: ${planName}`}
      actions={
        preview ? undefined : (
          <CardPill primary aria-label="Finish workout and log it" onClick={() => onAction({ kind: "invoke_tool", name: "end_workout_session", input: {} })}>
            <Flag className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
            Finish workout
          </CardPill>
        )
      }
    >
      {sets.length === 0 ? (
        <EmptyState
          size="inline"
          icon={Activity}
          title="No sets logged yet"
          description="Type a set below and it lands here."
        />
      ) : (
        <ul className="divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
          {sets.map((s, i) => {
            const latest = i === sets.length - 1;
            return (
              <li
                key={`${s.exercise}-${i}`}
                className={cn(
                  "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 px-3.5 py-2.5 text-sm",
                  latest && "bg-page"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "text-right text-xs",
                    latest ? "font-bold text-primary-700" : "text-ink-muted"
                  )}
                >
                  {i + 1}
                </span>
                <span
                  className={cn(
                    "min-w-0 truncate",
                    latest ? "font-bold text-ink" : "font-semibold text-ink-muted"
                  )}
                >
                  {s.exercise}
                </span>
                {/* Load and reps are the payload of the row — shrink-0 so they
                    are never the thing that gets cut. */}
                <span
                  className={cn(
                    "shrink-0 text-right",
                    latest ? "font-bold text-primary-800" : "text-ink-muted"
                  )}
                >
                  {s.weightKg > 0 ? `${setWeightLabel(s.weightKg, unit)} x ` : ""}
                  {s.reps} reps
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-3 flex items-start gap-2 rounded-inner bg-page px-3.5 py-2.5 text-[13px] leading-normal text-ink-muted">
        <Info aria-hidden="true" strokeWidth={2} className="mt-0.5 size-3.5 shrink-0 text-ink-muted" />
        <span className="min-w-0">
          {preview ? "Sample mode. Sign in to keep sets in a saved session." : <>Log sets by typing e.g. &ldquo;{unit === "kg" ? "bench 60 kg x 8" : "bench 135 lb x 8"}&rdquo;</>}
        </span>
      </p>
    </CoachCard>
  );
}
