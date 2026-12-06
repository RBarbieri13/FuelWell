"use client";

import type { ArtifactCardProps } from "./contract";
import { CoachReceipt, UndoPill } from "./card-family";

type WorkoutDeletedArtifact = {
  id: string;
  type: "workout_deleted";
  workoutId: string;
  name: string;
  canUndo?: boolean;
  undone?: boolean;
};

/** COA-10: after a confirmed delete, a white receipt with the workout's name and Undo. */
export function WorkoutDeletedCard({ artifact, onAction }: ArtifactCardProps<WorkoutDeletedArtifact>) {
  const name = artifact.name || "workout";
  if (artifact.undone) {
    return <CoachReceipt label={`Put back: ${name}`} done={false} title="Workout put back" detail={name} />;
  }
  return (
    <CoachReceipt
      label={`Workout removed: ${name}`}
      title="Workout removed"
      detail={name}
      action={
        (artifact.canUndo ?? true) && (
          <UndoPill
            label={`Undo removing ${name}`}
            onUndo={() => onAction({ kind: "undo_card", artifactId: artifact.id })}
          />
        )
      }
    />
  );
}
