"use client";

import { Check, Dumbbell, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SEMANTIC_TONES, toneStyles } from "@/lib/design/tones";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec, WorkoutEntry } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type WorkoutLoggedArtifact = ArtifactSpec & {
  workout: WorkoutEntry;
  undoable?: boolean;
  fromSession?: boolean;
};

function formatExercise(e: NonNullable<WorkoutEntry["exercises"]>[number]): string {
  const parts: string[] = [];
  if (e.sets !== undefined && e.reps !== undefined) parts.push(`${e.sets}x${e.reps}`);
  else if (e.sets !== undefined) parts.push(`${e.sets} sets`);
  else if (e.reps !== undefined) parts.push(`${e.reps} reps`);
  if (e.weightKg !== undefined && e.weightKg > 0) {
    parts.push(`@ ${Math.round(e.weightKg * 2.20462)} lb`);
  }
  return parts.join(" ");
}

export function WorkoutLoggedCard({ artifact, onAction }: ArtifactCardProps<WorkoutLoggedArtifact>) {
  const { workout } = artifact;

  if (!workout) {
    return (
      <div className="max-w-full rounded-card border border-hairline bg-surface p-2 shadow-e2">
        <EmptyState
          size="inline"
          icon={Dumbbell}
          title="No workout data"
          description="This message arrived without the workout details attached."
        />
      </div>
    );
  }

  const exercises = workout.exercises ?? [];
  const burned = workout.calories && workout.calories > 0 ? Math.round(workout.calories) : null;
  const distance =
    workout.distanceMiles && workout.distanceMiles > 0
      ? Math.round(workout.distanceMiles * 10) / 10
      : null;

  // Receipt (README 8.9): a completed Coach action, Undo kept in view.
  return (
    <div
      role="group"
      aria-label={`Workout logged: ${workout.name}`}
      data-own-edge
      className="max-w-full rounded-card border border-mint-line bg-mint-block px-3.5 py-3"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug text-ink">Workout logged</p>
          <p className="mt-0.5 text-xs text-neutral-600 [overflow-wrap:anywhere]">{workout.name}</p>
        </div>
        {artifact.undoable && (
          <button
            type="button"
            aria-label="Undo logging this workout"
            onClick={() => onAction({ kind: "invoke_tool", name: "undo_last_action", input: {} })}
            // Drawn at 32px; the ::after takes the hit area to 44px.
            className="fw-press relative inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface px-3 text-xs font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] hover:bg-primary-50"
          >
            <Undo2 className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
            Undo
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Badge variant="neutral" size="sm" className="bg-surface capitalize">
          {workout.category}
        </Badge>
        {artifact.fromSession && (
          <Badge variant="success" size="sm" className="bg-surface">
            from session
          </Badge>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        <Stat label="Duration" value={`${Math.round(workout.durationMin)}`} unit="min" emphasis />
        {burned !== null && (
          <Stat
            label="Burned"
            value={`${burned}`}
            unit="kcal"
            tint={toneStyles[SEMANTIC_TONES.calories].meter}
          />
        )}
        {distance !== null && <Stat label="Distance" value={`${distance}`} unit="mi" />}
      </dl>

      {exercises.length > 0 && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-3">
            <div className="type-eyebrow tracking-[0.14em] text-primary-700">Exercises</div>
            <span className="shrink-0 text-xs font-semibold text-ink-muted">
              {exercises.length}
            </span>
          </div>
          <ul className="mt-2 divide-y divide-hairline-soft overflow-hidden rounded-inner bg-surface">
            {exercises.map((e, i) => {
              const detail = formatExercise(e);
              return (
                <li
                  key={`${e.name}-${i}`}
                  className="flex items-baseline gap-2.5 px-3.5 py-2.5 text-sm"
                >
                  <span
                    aria-hidden="true"
                    className="w-4 shrink-0 text-right text-xs text-ink-muted"
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink">{e.name}</span>
                  {detail && (
                    <span className="shrink-0 text-[13px] text-ink-muted">{detail}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {workout.notes && (
        <p className="mt-3 rounded-inner bg-surface px-3.5 py-2.5 text-[13px] leading-normal text-ink-muted">
          {workout.notes}
        </p>
      )}

    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  tint,
  emphasis = false,
}: {
  label: string;
  value: string;
  unit: string;
  tint?: string;
  emphasis?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-inner bg-surface px-3 py-3">
      <dt className="flex items-center gap-1 text-xs font-semibold text-ink-muted">
        {tint && (
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: tint }}
          />
        )}
        <span className="min-w-0 truncate">{label}</span>
      </dt>
      <dd className="mt-1 flex items-baseline gap-1">
        <span className={`type-figure ${emphasis ? "text-primary-800" : "text-ink"}`}>
          {value}
        </span>
        <span className="text-xs text-ink-muted">{unit}</span>
      </dd>
    </div>
  );
}
