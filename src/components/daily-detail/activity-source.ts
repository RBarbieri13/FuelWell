import type { DistanceUnit } from "@/lib/workout-estimates";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { WorkoutLogPersistence } from "@/lib/use-workout-log";

export type ActivitySource = {
  workouts: WorkoutEntry[];
  includeSamples: boolean;
  /** Settings' distance unit; distances are stored in miles. */
  distanceUnit?: DistanceUnit;
};

/**
 * Sample activities belong to the default preview sample user only. A signed-in
 * account sees its own persisted workouts, and only once the log has loaded
 * for that same account, so a previous account's rows never flash through.
 */
export function resolveActivitySource({
  preview,
  owner,
  persistence,
  workouts,
  newPreviewUser = false,
}: {
  preview: boolean;
  owner: string | null;
  persistence: Pick<WorkoutLogPersistence, "mode" | "userId">;
  workouts: WorkoutEntry[];
  /** A preview user who finished setup starts on an empty day (DECISIONS call 9). */
  newPreviewUser?: boolean;
}): ActivitySource {
  if (preview) return { workouts, includeSamples: !newPreviewUser };
  const loadedForOwner =
    owner !== null && persistence.mode === "authenticated" && persistence.userId === owner;
  return { workouts: loadedForOwner ? workouts : [], includeSamples: false };
}

export type ActivityLogState = "loading" | "unavailable" | "ready";

/**
 * Whether the Fitness page may state what was logged today. A failed first
 * load leaves the mode "unknown", so the error is checked before anything else
 * that is not a completed load. After a load for this owner the rows stay
 * known through later saves, refreshes or a failed save that rolled back.
 */
export function resolveActivityLogState({
  preview,
  owner,
  persistence,
}: {
  preview: boolean;
  owner: string | null;
  persistence: Pick<WorkoutLogPersistence, "mode" | "status" | "userId">;
}): ActivityLogState {
  if (preview) return "ready";
  if (owner !== null && persistence.mode === "authenticated" && persistence.userId === owner) {
    return "ready";
  }
  if (owner === null && persistence.mode === "anonymous") return "ready";
  if (persistence.status === "error") return "unavailable";
  return "loading";
}

/**
 * Short stand-in for an activity-derived figure while the log is not ready,
 * so a tile never reads 0 for activity nobody has counted yet. Kept to one
 * short word because it sits in the large number slot of a 2-up phone tile.
 */
export function pendingActivityValue(state: ActivityLogState): "Loading" | "Unknown" | null {
  if (state === "loading") return "Loading";
  if (state === "unavailable") return "Unknown";
  return null;
}

export function activitySignalsDetail(state: ActivityLogState, count: number): string {
  if (state === "loading") return "Loading activity signals...";
  if (state === "unavailable") return "Activity signals unavailable";
  return `${count} activity signal${count === 1 ? "" : "s"} counted today`;
}
