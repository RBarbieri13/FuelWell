"use client";

import type { ArtifactCardProps } from "./contract";
import { CoachReceipt, UndoPill } from "./card-family";

type WorkoutDeletedArtifact = {
  id: string;
  type: "workout_deleted";
  workoutId: string;
  name: string;
};

/** COA-10: after a confirmed delete, a white receipt with the workout's name and Undo. */
export function WorkoutDeletedCard({ artifact, onAction }: ArtifactCardProps<WorkoutDeletedArtifact>) {
  const name = artifact.name || "workout";
  return (
    <CoachReceipt
      label={`Workout removed: ${name}`}
      title="Workout removed"
      detail={name}
      action={
        <UndoPill
          label={`Undo removing ${name}`}
          onUndo={() => onAction({ kind: "invoke_tool", name: "undo_last_action", input: {} })}
        />
      }
    />
  );
}
