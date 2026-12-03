import type { WorkoutEntry } from "@/lib/coach/types";

export type ActivitySourceLabel = "Logged" | "Manual" | "Estimated";

// Mirrors the fitness view's mapping (detail-surfaces.tsx): coach and plan rows
// are logged; hand-entered rows are manual; anything else has an estimated burn.
// WorkoutEntry has no wearable-connection field, so a disconnected-signal state
// cannot be derived here.
export function activitySourceLabel(workout: Pick<WorkoutEntry, "source">): ActivitySourceLabel {
  if (workout.source === "coach" || workout.source === "database") return "Logged";
  if (workout.source === "manual_activity") return "Manual";
  return "Estimated";
}
