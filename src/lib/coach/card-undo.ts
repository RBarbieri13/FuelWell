import type { ArtifactSpec, CoachMutation } from "./types";

/**
 * The change a card's Undo reverses, named by the inverse it needs and the row it touches.
 * The server only undoes a card whose target matches the one undo it holds for the member.
 */
export type CardUndoTarget = { kind: "remove_meal" | "remove_workout" | "add_meal" | "add_workout"; id: string };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function cardUndoTarget(artifact: ArtifactSpec): CardUndoTarget | null {
  switch (artifact.type) {
    case "meal_logged": {
      const id = record(artifact.meal).id;
      return artifact.undoable && typeof id === "string" ? { kind: "remove_meal", id } : null;
    }
    case "workout_logged": {
      const id = record(artifact.workout).id;
      return artifact.undoable && typeof id === "string" ? { kind: "remove_workout", id } : null;
    }
    case "meal_deleted":
      return typeof artifact.mealId === "string" ? { kind: "add_meal", id: artifact.mealId } : null;
    case "workout_deleted":
      return typeof artifact.workoutId === "string" ? { kind: "add_workout", id: artifact.workoutId } : null;
    default:
      return null;
  }
}

export function inverseMatchesTarget(inverse: CoachMutation, target: CardUndoTarget): boolean {
  if (inverse.kind !== target.kind) return false;
  switch (inverse.kind) {
    case "remove_meal":
      return inverse.mealId === target.id;
    case "remove_workout":
      return inverse.workoutId === target.id;
    case "add_meal":
      return inverse.meal.id === target.id;
    case "add_workout":
      return inverse.workout.id === target.id;
    default:
      return false;
  }
}

type TranscriptItem = { artifacts: ArtifactSpec[] };

/**
 * Only the newest undoable card in the chat offers Undo. Once any undo has run after it,
 * or it was undone itself, nothing older can be undone from a card.
 */
export function latestUndoableArtifactId(items: TranscriptItem[], sampleMode: boolean): string | null {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const artifacts = items[i].artifacts ?? [];
    for (let j = artifacts.length - 1; j >= 0; j -= 1) {
      const artifact = artifacts[j];
      if (artifact.type === "undo_confirm") return null;
      const target = cardUndoTarget(artifact);
      if (!target) continue;
      if (artifact.undone) return null;
      // The sample store keeps no copy of a deleted row, so a sample delete cannot be put back.
      if (sampleMode && (target.kind === "add_meal" || target.kind === "add_workout")) return null;
      return artifact.id;
    }
  }
  return null;
}
