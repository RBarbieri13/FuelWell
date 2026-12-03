import { commitLogChange, type LogWrite } from "@/lib/log-transaction";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { WorkoutEntry } from "@/lib/coach/types";

const WORKOUT_KEY_PREFIX = "workout-entry:";
const ACTIVITY_KEY_PREFIX = "activity-entry:";

type WorkoutSessionRow = {
  id: string;
  idempotency_key: string;
  workout_library_id: string | null;
  title: string;
  session_date: string;
  started_at: string | null;
  duration_minutes: number | null;
  calories_burned: number | string | null;
  source: string;
  notes: string | null;
  workout_exercises?: WorkoutExerciseRow[];
};

type WorkoutExerciseRow = {
  id: string;
  name: string;
  position: number;
  target_sets: number | null;
  target_reps: string | null;
  workout_sets?: WorkoutSetRow[];
};

type WorkoutSetRow = {
  set_number: number;
  reps: number | string | null;
  weight_kg: number | string | null;
};

type ActivityRow = {
  idempotency_key: string;
  activity_date: string;
  activity_type: string;
  source: string;
  started_at: string | null;
  duration_minutes: number | null;
  calories_burned: number | string | null;
  distance_meters: number | string | null;
  metadata: Record<string, unknown> | null;
  notes: string | null;
};

function finiteNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function clientId(key: string, prefix: string, date: string) {
  const datedPrefix = `${prefix}${date}:`;
  return key.startsWith(datedPrefix) ? key.slice(datedPrefix.length) : key;
}

function workoutSource(source: string): WorkoutEntry["source"] {
  if (source === "coach" || source === "database" || source === "manual_edit") {
    return source;
  }
  return "manual_edit";
}

function sessionToEntry(row: WorkoutSessionRow): WorkoutEntry {
  const exercises = [...(row.workout_exercises ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((exercise) => {
      const sets = [...(exercise.workout_sets ?? [])].sort(
        (a, b) => a.set_number - b.set_number,
      );
      const firstSet = sets[0];
      const reps = finiteNumber(firstSet?.reps) ?? finiteNumber(exercise.target_reps);
      const weightKg = finiteNumber(firstSet?.weight_kg);
      return {
        name: exercise.name,
        sets: exercise.target_sets ?? (sets.length || undefined),
        ...(reps === undefined ? {} : { reps }),
        ...(weightKg === undefined ? {} : { weightKg }),
      };
    });

  return {
    id: clientId(row.idempotency_key, WORKOUT_KEY_PREFIX, row.session_date),
    name: row.title,
    category: row.workout_library_id || "Workout",
    durationMin: row.duration_minutes ?? 0,
    loggedAt: row.started_at ?? `${row.session_date}T12:00:00.000Z`,
    ...(finiteNumber(row.calories_burned) === undefined
      ? {}
      : { calories: finiteNumber(row.calories_burned) }),
    source: workoutSource(row.source),
    ...(exercises.length === 0 ? {} : { exercises }),
    ...(row.notes ? { notes: row.notes } : {}),
  };
}

function activityToEntry(row: ActivityRow): WorkoutEntry {
  const metadata = row.metadata ?? {};
  const distanceMeters = finiteNumber(row.distance_meters);
  const name = typeof metadata.name === "string" ? metadata.name : row.activity_type;
  const met = finiteNumber(metadata.met as number | string | null | undefined);
  return {
    id: clientId(row.idempotency_key, ACTIVITY_KEY_PREFIX, row.activity_date),
    name,
    category: row.activity_type,
    durationMin: row.duration_minutes ?? 0,
    loggedAt: row.started_at ?? `${row.activity_date}T12:00:00.000Z`,
    ...(finiteNumber(row.calories_burned) === undefined
      ? {}
      : { calories: finiteNumber(row.calories_burned) }),
    ...(distanceMeters === undefined ? {} : { distanceMiles: distanceMeters / 1609.344 }),
    ...(met === undefined ? {} : { met }),
    source: "manual_activity",
    ...(row.notes ? { notes: row.notes } : {}),
  };
}

export async function loadWorkoutLog(
  supabase: SupabaseClient,
  userId: string,
  date: string,
): Promise<WorkoutEntry[]> {
  const [sessionsResult, activitiesResult] = await Promise.all([
    supabase
      .from("workout_sessions")
      .select(`
        id,
        idempotency_key,
        workout_library_id,
        title,
        session_date,
        started_at,
        duration_minutes,
        calories_burned,
        source,
        notes,
        workout_exercises (
          id,
          name,
          position,
          target_sets,
          target_reps,
          workout_sets (set_number, reps, weight_kg)
        )
      `)
      .eq("user_id", userId)
      .eq("session_date", date)
      .order("created_at", { ascending: true }),
    supabase
      .from("activity_entries")
      .select(`
        idempotency_key,
        activity_date,
        activity_type,
        source,
        started_at,
        duration_minutes,
        calories_burned,
        distance_meters,
        metadata,
        notes
      `)
      .eq("user_id", userId)
      .eq("activity_date", date)
      .order("created_at", { ascending: true }),
  ]);

  if (sessionsResult.error) throw new Error(sessionsResult.error.message);
  if (activitiesResult.error) throw new Error(activitiesResult.error.message);

  return [
    ...((sessionsResult.data ?? []) as unknown as WorkoutSessionRow[]).map(sessionToEntry),
    ...((activitiesResult.data ?? []) as unknown as ActivityRow[]).map(activityToEntry),
  ].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
}

export async function saveWorkoutEntry(
  supabase: SupabaseClient, userId: string, date: string, entry: WorkoutEntry, write?: LogWrite,
): Promise<WorkoutEntry[]> {
  await commitLogChange(supabase, userId, date, "UTC", "save_workout", entry, write);
  return loadWorkoutLog(supabase, userId, date);
}

export async function deleteWorkoutEntry(
  supabase: SupabaseClient, userId: string, date: string, entryId: string, write?: LogWrite,
): Promise<WorkoutEntry[]> {
  await commitLogChange(supabase, userId, date, "UTC", "delete_workout", { id: entryId }, write);
  return loadWorkoutLog(supabase, userId, date);
}
