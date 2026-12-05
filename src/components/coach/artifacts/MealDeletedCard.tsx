"use client";

import type { ArtifactCardProps } from "./contract";
import { CoachReceipt, UndoPill } from "./card-family";

type MealDeletedArtifact = {
  id: string;
  type: "meal_deleted";
  mealId: string;
  name: string;
  canUndo?: boolean;
  undone?: boolean;
};

/** A removal receipt: white, the name it removed, and Undo in one tap (DECISIONS call 5). */
export function MealDeletedCard({ artifact, onAction }: ArtifactCardProps<MealDeletedArtifact>) {
  const name = artifact.name || "meal";
  if (artifact.undone) {
    return <CoachReceipt label={`Put back: ${name}`} done={false} title="Meal put back" detail={name} />;
  }
  return (
    <CoachReceipt
      label={`Deleted: ${name}`}
      title="Meal removed"
      detail={name}
      action={
        (artifact.canUndo ?? true) && (
          <UndoPill
            label={`Undo deleting ${name}`}
            onUndo={() => onAction({ kind: "undo_card", artifactId: artifact.id })}
          />
        )
      }
    />
  );
}
