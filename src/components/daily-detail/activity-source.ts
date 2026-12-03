import type { WorkoutEntry } from "@/lib/coach/types";
import type { WorkoutLogPersistence } from "@/lib/use-workout-log";

export type ActivitySource = {
  workouts: WorkoutEntry[];
  includeSamples: boolean;
};

/**
 * Sample activities belong to the preview sample user only. A signed-in
 * account sees its own persisted workouts, and only once the log has loaded
 * for that same account, so a previous account's rows never flash through.
 */
export function resolveActivitySource({
  preview,
  owner,
  persistence,
  workouts,
}: {
  preview: boolean;
  owner: string | null;
  persistence: Pick<WorkoutLogPersistence, "mode" | "userId">;
  workouts: WorkoutEntry[];
}): ActivitySource {
  if (preview) return { workouts, includeSamples: true };
  const loadedForOwner =
    owner !== null && persistence.mode === "authenticated" && persistence.userId === owner;
  return { workouts: loadedForOwner ? workouts : [], includeSamples: false };
}
