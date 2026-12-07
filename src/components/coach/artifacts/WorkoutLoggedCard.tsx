"use client";

import { Check, Dumbbell } from "lucide-react";
import { SEMANTIC_TONES, toneStyles } from "@/lib/design/tones";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec, WorkoutEntry } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardPageLink, CoachCard, CoachReceipt, UndoPill } from "./card-family";
import { kgIn } from "./weight-label";
import { useUnits } from "@/components/settings/use-units";
import { weightUnitFor, type WeightUnit } from "@/lib/progress-view";
import { KM_PER_MILE, distanceUnitFor } from "@/lib/workout-estimates";

type WorkoutLoggedArtifact = ArtifactSpec & {
  workout: WorkoutEntry;
  undoable?: boolean;
  canUndo?: boolean;
  undone?: boolean;
  fromSession?: boolean;
};

export function formatExercise(e: NonNullable<WorkoutEntry["exercises"]>[number], unit: WeightUnit): string {
  const parts: string[] = [];
  if (e.sets !== undefined && e.reps !== undefined) parts.push(`${e.sets}x${e.reps}`);
  else if (e.sets !== undefined) parts.push(`${e.sets} sets`);
  else if (e.reps !== undefined) parts.push(`${e.reps} reps`);
  if (e.weightKg !== undefined && e.weightKg > 0) {
    const value = kgIn(unit, e.weightKg);
    parts.push(`@ ${unit === "kg" ? Math.round(value * 10) / 10 : Math.round(value)} ${unit}`);
  }
  return parts.join(" ");
}

export function WorkoutLoggedCard({ artifact, onAction }: ArtifactCardProps<WorkoutLoggedArtifact>) {
  const { workout } = artifact;
  const { units } = useUnits();
  const weightUnit = weightUnitFor(units);
  const distanceUnit = distanceUnitFor(units);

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

  if (artifact.undone) {
    return <CoachReceipt label={`Removed: ${workout.name}`} done={false} title="Workout removed" detail={workout.name} struck />;
  }

  const exercises = workout.exercises ?? [];
  const burned = workout.calories && workout.calories > 0 ? Math.round(workout.calories) : null;
  const distance =
    workout.distanceMiles && workout.distanceMiles > 0
      ? Math.round(workout.distanceMiles * (distanceUnit === "km" ? KM_PER_MILE : 1) * 10) / 10
      : null;

  return (
    <CoachCard
      icon={Check}
      eyebrow={`Logged · ${workout.category}${artifact.fromSession ? " · from session" : ""}`}
      title={workout.name}
      aside={`${Math.round(workout.durationMin)} min`}
      label={`Workout logged: ${workout.name}`}
      actions={
        <>
          {(artifact.canUndo ?? artifact.undoable) && (
            <UndoPill label="Undo logging this workout" onUndo={() => onAction({ kind: "undo_card", artifactId: artifact.id })} />
          )}
          <CardPageLink href="/app/workouts">Open Move</CardPageLink>
        </>
      }
    >
      <dl className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        <Stat label="Duration" value={`${Math.round(workout.durationMin)}`} unit="min" />
        {burned !== null && <Stat label="Burned" value={`${burned}`} unit="kcal" tint={toneStyles[SEMANTIC_TONES.calories].meter} />}
        {distance !== null && <Stat label="Distance" value={`${distance}`} unit={distanceUnit} />}
      </dl>
      {exercises.length > 0 && (
        <ul className="mt-3 divide-y divide-hairline-soft">
          {exercises.map((e, i) => {
            const detail = formatExercise(e, weightUnit);
            return (
              <li key={`${e.name}-${i}`} className="flex items-baseline gap-2.5 py-2.5 text-sm">
                <span aria-hidden="true" className="w-4 shrink-0 text-right text-xs text-ink-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 font-semibold text-ink [overflow-wrap:anywhere]">{e.name}</span>
                {detail && <span className="shrink-0 text-[13px] text-ink-muted">{detail}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {workout.notes && <p className="mt-3 rounded-inner bg-page px-3.5 py-2.5 text-[13px] leading-normal text-ink-muted">{workout.notes}</p>}
    </CoachCard>
  );
}

function Stat({
  label,
  value,
  unit,
  tint,
}: {
  label: string;
  value: string;
  unit: string;
  tint?: string;
}) {
  return (
    <div className="min-w-0 rounded-inner bg-page px-3 py-3">
      <dt className="flex items-center gap-1 text-xs font-semibold text-ink-muted">
        {tint && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: tint }} />}
        <span className="min-w-0 truncate">{label}</span>
      </dt>
      <dd className="mt-1 flex items-baseline gap-1">
        <span className="type-figure text-ink">{value}</span>
        <span className="text-xs text-ink-muted">{unit}</span>
      </dd>
    </div>
  );
}
