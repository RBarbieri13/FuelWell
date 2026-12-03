import type { WorkoutEntry } from "@/lib/coach/types";
import type { IntegrationDailySummary } from "@/lib/goal-context";

export const ACTIVITY_SOURCE_LABELS = [
  "Logged",
  "Logged · est. kcal",
  "Manual",
  "Manual · est. kcal",
  "Estimated",
] as const;

export type ActivitySourceLabel = (typeof ACTIVITY_SOURCE_LABELS)[number];
export type ActivitySourceOrigin = "logged" | "manual" | "estimated";

// Differs from the fitness view (detail-surfaces.tsx), which folds manual_activity
// into "Estimated": here the badge names who entered the row and, separately,
// whether its burn is an estimate. No workout source carries device-measured
// calories, so any burn on a Logged or Manual row is an estimate. manual_edit,
// missing and unknown sources fall to the conservative "Estimated".
export function activitySource(
  workout: Pick<WorkoutEntry, "source" | "calories">,
): { origin: ActivitySourceOrigin; label: ActivitySourceLabel } {
  const hasBurn = Math.round(workout.calories ?? 0) > 0;
  if (workout.source === "coach" || workout.source === "database") {
    return { origin: "logged", label: hasBurn ? "Logged · est. kcal" : "Logged" };
  }
  if (workout.source === "manual_activity") {
    return { origin: "manual", label: hasBurn ? "Manual · est. kcal" : "Manual" };
  }
  return { origin: "estimated", label: "Estimated" };
}

export function activitySourceLabel(workout: Pick<WorkoutEntry, "source" | "calories">): ActivitySourceLabel {
  return activitySource(workout).label;
}

// Settings shows every status other than connected or preview sample as
// "Disconnected"; the timeline uses the same rule, so a missing or unknown
// status also reads as not connected. Until the state is known the store holds a
// disconnected placeholder, so calling that Disconnected would be untrue.
export function activitySignalNotice(
  integration: Pick<IntegrationDailySummary, "status" | "sourceLabel"> | undefined,
  known = true,
): { label: "Disconnected"; title: string; detail: string } | null {
  if (!known) return null;
  if (integration?.status === "connected" || integration?.status === "preview_sample") return null;
  return {
    label: "Disconnected",
    title: integration?.sourceLabel || "Wearable",
    detail: "No wearable data reaches this timeline. Burns shown here are estimates from what you log.",
  };
}
