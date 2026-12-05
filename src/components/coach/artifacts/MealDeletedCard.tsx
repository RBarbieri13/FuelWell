"use client";

import type { ArtifactCardProps } from "./contract";
import { CoachReceipt, UndoPill } from "./card-family";

type MealDeletedArtifact = {
  id: string;
  type: "meal_deleted";
  mealId: string;
  name: string;
};

/** A removal receipt: white, the name it removed, and Undo in one tap (DECISIONS call 5). */
export function MealDeletedCard({ artifact, onAction }: ArtifactCardProps<MealDeletedArtifact>) {
  const name = artifact.name || "meal";
  return (
    <CoachReceipt
      label={`Deleted: ${name}`}
      title="Meal removed"
      detail={name}
      action={
        <UndoPill
          label={`Undo deleting ${name}`}
          onUndo={() => onAction({ kind: "invoke_tool", name: "undo_last_action", input: {} })}
        />
      }
    />
  );
}
