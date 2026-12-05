"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { Dumbbell, Play } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardPageLink, CardPill, CoachCard } from "./card-family";

type PlanExercise = { name: string; sets: number; reps: number; restSec: number };

type WorkoutPlanArtifact = ArtifactSpec & {
  planId: string;
  focus: string;
  durationMin: number;
  exercises: PlanExercise[];
};

export function WorkoutPlanCard({ artifact, onAction }: ArtifactCardProps<WorkoutPlanArtifact>) {
  const preview = usePreviewIdentity();
  const exercises = artifact.exercises ?? [];
  const focusLabel = (artifact.focus ?? "workout").replace(/_/g, " ");

  return (
    <CoachCard
      icon={Dumbbell}
      eyebrow="Workout plan"
      aside={`${Math.round(artifact.durationMin)} min`}
      title={<span className="capitalize">{focusLabel}</span>}
      meta={preview ? "Sign in to track this workout across messages." : undefined}
      label={`Workout plan: ${focusLabel}`}
      bodyClassName="pt-1"
      actions={
        <>
          {exercises.length > 0 && !preview && (
            <CardPill
              primary
              aria-label={`Start ${focusLabel} workout`}
              onClick={() => onAction({ kind: "invoke_tool", name: "start_workout_session", input: { plan_id: artifact.planId } })}
            >
              <Play className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
              Start workout
            </CardPill>
          )}
          <CardPageLink href="/app/workouts">Open in Move</CardPageLink>
        </>
      }
    >
      {exercises.length === 0 ? (
        <EmptyState
          size="inline"
          icon={Dumbbell}
          title="No exercises in this plan"
          description="Ask the coach to rebuild it with a focus and a time budget."
        />
      ) : (
        <ol className="divide-y divide-hairline-soft">
          {exercises.map((e, i) => (
            <li key={`${e.name}-${i}`} className="flex items-center gap-2.5 py-2.5">
              <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-page text-xs font-bold text-ink-muted">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{e.name}</span>
              <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline-strong">
                {e.sets} × {e.reps}
              </span>
              <span className="w-9 shrink-0 text-right text-[13px] text-ink-muted">
                {e.restSec}s<span className="sr-only"> rest</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </CoachCard>
  );
}
