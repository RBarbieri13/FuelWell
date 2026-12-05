"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { Dumbbell, Play, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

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
    <Card padding="sm" className="min-w-0 max-w-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="type-eyebrow tracking-[0.14em] text-primary-700">Workout plan</div>
          {/* `capitalize` is applied in CSS, not by rewriting the string — the
              focus label stays lowercase in the DOM. */}
          <h3 className="type-card-title mt-1.5 capitalize text-ink">{focusLabel}</h3>
          {exercises.length > 0 && (
            <p className="mt-1 text-sm leading-normal text-ink-muted">
              {`${exercises.length} exercise${exercises.length === 1 ? "" : "s"}`}
            </p>
          )}
        </div>
        <Badge variant="neutral" size="sm" className="shrink-0">
          <Timer className="size-3" strokeWidth={2.25} aria-hidden="true" />
          {Math.round(artifact.durationMin)} min
        </Badge>
      </div>

      {exercises.length === 0 ? (
        <EmptyState
          size="inline"
          icon={Dumbbell}
          title="No exercises in this plan"
          description="Ask the coach to rebuild it with a focus and a time budget."
          className="mt-3"
        />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 px-3.5 pb-1.5 text-xs font-semibold text-ink-muted">
            <span aria-hidden="true" />
            <span>Exercise</span>
            <span className="text-right">Sets · rest</span>
          </div>
          <ol className="divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
            {exercises.map((e, i) => (
              <li
                key={`${e.name}-${i}`}
                className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 px-3.5 py-3 text-sm"
              >
                <span className="text-right text-xs text-ink-muted">{i + 1}</span>
                <span className="min-w-0 truncate font-semibold text-ink">{e.name}</span>
                {/* Sets and rest never truncate — the whole point of the row. */}
                <span className="shrink-0 text-right text-[13px] font-bold text-ink">
                  {e.sets}x{e.reps}
                  <span className="ml-1.5 font-normal text-ink-muted">{e.restSec}s rest</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}

      {preview ? <p className="mt-4 text-sm text-ink-muted">Sign in to track this workout across messages.</p> : <Button
        type="button"
        size="md"
        aria-label={`Start ${focusLabel} workout`}
        onClick={() =>
          onAction({
            kind: "invoke_tool",
            name: "start_workout_session",
            input: { plan_id: artifact.planId },
          })
        }
        className="mt-4 w-full"
      >
        <Play className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
        Start workout
      </Button>}
    </Card>
  );
}
