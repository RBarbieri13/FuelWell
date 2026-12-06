"use client";

import { useEffect } from "react";
import { Undo2 } from "lucide-react";

export type UndoToastState = { artifactId: string; text: string };

const TOAST_MS = 6000;

/** COA-06 step 1: a short note above the composer right after Coach saves, with Undo in one tap. */
export function CoachUndoToast({
  toast,
  onUndo,
  onDismiss,
}: {
  toast: UndoToastState;
  onUndo: (artifactId: string) => void;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div
      role="status"
      data-testid="coach-undo-toast"
      className="flex min-w-0 items-center gap-3 rounded-full bg-ink py-1.5 pr-1.5 pl-4 text-sm text-white shadow-e2"
    >
      <span className="min-w-0 flex-1 truncate">{toast.text}</span>
      <button
        type="button"
        onClick={() => onUndo(toast.artifactId)}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 font-bold text-primary-200 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-200"
      >
        <Undo2 className="size-4" strokeWidth={2.4} aria-hidden="true" />
        Undo
      </button>
    </div>
  );
}

export function undoToastText(artifact: Record<string, unknown>): string {
  const named = (value: unknown) => {
    const name = value && typeof value === "object" ? (value as { name?: unknown }).name : undefined;
    return typeof name === "string" && name ? name : null;
  };
  switch (artifact.type) {
    case "meal_logged":
      return `Logged ${named(artifact.meal) ?? "meal"}`;
    case "workout_logged":
      return `Logged ${named(artifact.workout) ?? "workout"}`;
    case "meal_deleted":
    case "workout_deleted":
      return `Removed ${typeof artifact.name === "string" && artifact.name ? artifact.name : "item"}`;
    default:
      return "Saved";
  }
}
