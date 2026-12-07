import type { WorkoutEntry } from "@/lib/coach/types";
import type { WorkoutExercise, WorkoutType } from "@/lib/workout-library";

/**
 * Live session state (WKT-02, WKT-03). Time is kept as timestamps, not as a
 * ticking counter, so a paused or backgrounded session reads the same clock
 * when it comes back.
 */
export type SessionSet = { at: number; weightLb?: number; reps?: number };

export type SessionRest = {
  exerciseId: string;
  setIndex: number;
  startedAt: number;
  seconds: number;
};

export type SessionState = {
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
  sets: Record<string, SessionSet>;
  weights: Record<string, number>;
  /** Reps typed for one set, keyed like `sets`; a set without an entry uses the plan's figure. */
  reps: Record<string, number>;
  notes: Record<string, string>;
  swaps: Record<string, string>;
  rest: SessionRest | null;
};

export type SessionWorkout = {
  id: string;
  title: string;
  duration: string;
  workoutType: WorkoutType;
  estimatedBurn: string;
};

export function newSession(now: number): SessionState {
  return { startedAt: now, pausedAt: null, pausedMs: 0, sets: {}, weights: {}, reps: {}, notes: {}, swaps: {}, rest: null };
}

export function setKey(exerciseId: string, index: number) {
  return `${exerciseId}#${index}`;
}

export function setCount(exercise: Pick<WorkoutExercise, "sets">) {
  return Math.max(1, exercise.sets);
}

export function totalSets(plan: readonly Pick<WorkoutExercise, "sets">[]) {
  return plan.reduce((sum, exercise) => sum + setCount(exercise), 0);
}

export function doneSets(state: SessionState, exercise: Pick<WorkoutExercise, "id" | "sets">) {
  return Array.from({ length: setCount(exercise) }, (_, index) => setKey(exercise.id, index)).filter(
    (key) => key in state.sets,
  ).length;
}

export function doneCount(state: SessionState, plan: readonly Pick<WorkoutExercise, "id" | "sets">[]) {
  return plan.reduce((sum, exercise) => sum + doneSets(state, exercise), 0);
}

/** The first set not yet done, in plan order; null once every set is done. */
export function currentPosition(state: SessionState, plan: readonly Pick<WorkoutExercise, "id" | "sets">[]) {
  for (let exerciseIndex = 0; exerciseIndex < plan.length; exerciseIndex += 1) {
    const exercise = plan[exerciseIndex];
    for (let setIndex = 0; setIndex < setCount(exercise); setIndex += 1) {
      if (!(setKey(exercise.id, setIndex) in state.sets)) return { exerciseIndex, setIndex };
    }
  }
  return null;
}

export function elapsedMs(state: SessionState, now: number) {
  const end = state.pausedAt ?? now;
  return Math.max(0, end - state.startedAt - state.pausedMs);
}

export function pause(state: SessionState, now: number): SessionState {
  return state.pausedAt === null ? { ...state, pausedAt: now } : state;
}

export function resume(state: SessionState, now: number): SessionState {
  if (state.pausedAt === null) return state;
  const paused = Math.max(0, now - state.pausedAt);
  return {
    ...state,
    pausedAt: null,
    pausedMs: state.pausedMs + paused,
    rest: state.rest ? { ...state.rest, startedAt: state.rest.startedAt + paused } : null,
  };
}

/** Upper end of a rest range: "45-60 sec" is 60, "2 min" is 120, "as needed" has no timer. */
export function restSeconds(rest: string) {
  const numbers = Array.from(rest.matchAll(/\d+/g)).map((match) => Number(match[0]));
  if (numbers.length === 0) return 0;
  const top = Math.max(...numbers);
  return /min/i.test(rest) ? top * 60 : top;
}

/** "8-10" plans 8; "steady" or "AMRAP" has no figure to step from. */
export function plannedReps(reps: string | undefined) {
  const value = Number.parseInt(reps ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** What this set will log: what was typed for it, else the last set done of the move, else the plan. */
export function repsFor(
  state: SessionState,
  exercise: Pick<WorkoutExercise, "id"> & Partial<Pick<WorkoutExercise, "reps">>,
  setIndex: number,
) {
  const typed = state.reps?.[setKey(exercise.id, setIndex)];
  if (typed !== undefined) return typed;
  for (let index = setIndex - 1; index >= 0; index -= 1) {
    const earlier = state.sets[setKey(exercise.id, index)]?.reps;
    if (earlier !== undefined) return earlier;
  }
  return plannedReps(exercise.reps);
}

export function setReps(state: SessionState, exerciseId: string, setIndex: number, reps: number): SessionState {
  return { ...state, reps: { ...state.reps, [setKey(exerciseId, setIndex)]: reps } };
}

export function markSet(
  state: SessionState,
  exercise: Pick<WorkoutExercise, "id" | "rest"> & Partial<Pick<WorkoutExercise, "reps">>,
  setIndex: number,
  now: number,
  { lastSet }: { lastSet: boolean },
): SessionState {
  const weightLb = state.weights[exercise.id];
  const reps = repsFor(state, exercise, setIndex);
  const seconds = lastSet ? 0 : restSeconds(exercise.rest);
  return {
    ...state,
    sets: {
      ...state.sets,
      [setKey(exercise.id, setIndex)]: { at: now, ...(weightLb ? { weightLb } : {}), ...(reps !== undefined ? { reps } : {}) },
    },
    rest: seconds > 0 ? { exerciseId: exercise.id, setIndex, startedAt: now, seconds } : null,
  };
}

export function unmarkSet(state: SessionState, exerciseId: string, setIndex: number): SessionState {
  const sets = { ...state.sets };
  delete sets[setKey(exerciseId, setIndex)];
  const rest = state.rest?.exerciseId === exerciseId && state.rest.setIndex === setIndex ? null : state.rest;
  return { ...state, sets, rest };
}

export function restLeft(state: SessionState, now: number) {
  if (!state.rest) return 0;
  const clock = state.pausedAt ?? now;
  return Math.max(0, state.rest.seconds - Math.floor((clock - state.rest.startedAt) / 1000));
}

export function adjustRest(state: SessionState, deltaSeconds: number): SessionState {
  if (!state.rest) return state;
  return { ...state, rest: { ...state.rest, seconds: Math.max(0, state.rest.seconds + deltaSeconds) } };
}

export function parseMinutes(duration: string) {
  const match = duration.match(/(\d+)/);
  return match ? Number(match[1]) : 30;
}

export function averageBurn(estimatedBurn: string) {
  const values = Array.from(estimatedBurn.matchAll(/(\d+)/g)).map((match) => Number(match[1]));
  if (values.length === 0) return undefined;
  return Math.round(values.reduce((total, value) => total + value, 0) / values.length);
}

/** Minutes left at the plan's own pace: planned minutes per set times the sets still to do. */
export function minutesLeft(workout: Pick<SessionWorkout, "duration">, total: number, done: number) {
  if (total === 0) return 0;
  return Math.max(0, Math.round((parseMinutes(workout.duration) * (total - done)) / total));
}

/** Burn for the minutes actually spent, at the plan's average rate. */
export function sessionBurn(workout: Pick<SessionWorkout, "duration" | "estimatedBurn">, minutes: number) {
  const planned = averageBurn(workout.estimatedBurn);
  if (planned === undefined) return undefined;
  return Math.round((planned / parseMinutes(workout.duration)) * minutes);
}

export function sessionMinutes(state: SessionState, now: number) {
  return Math.max(1, Math.round(elapsedMs(state, now) / 60000));
}

export function displayName(state: SessionState, exercise: Pick<WorkoutExercise, "id" | "name">) {
  return state.swaps[exercise.id] ?? exercise.name;
}

const LB_PER_KG = 2.20462;

/**
 * The entry a finished session writes (fault 6): only ticked sets, moves
 * with none dropped, the real elapsed time and a burn scaled to it. Null
 * when nothing was ticked, so there is nothing to log.
 */
export function buildSessionEntry({
  workout,
  plan,
  state,
  now,
}: {
  workout: SessionWorkout;
  plan: readonly WorkoutExercise[];
  state: SessionState;
  now: number;
}): WorkoutEntry | null {
  const exercises = plan
    .map((exercise) => {
      const done = Array.from({ length: setCount(exercise) }, (_, index) => state.sets[setKey(exercise.id, index)]).filter(
        (set): set is SessionSet => Boolean(set),
      );
      if (done.length === 0) return null;
      const weights = done.map((set) => set.weightLb ?? 0).filter((weight) => weight > 0);
      // The entry holds one reps figure per move, so sets with different reps log their rounded average.
      const doneReps = done.map((set) => set.reps).filter((value): value is number => value !== undefined);
      const reps = doneReps.length
        ? Math.round(doneReps.reduce((sum, value) => sum + value, 0) / doneReps.length)
        : plannedReps(exercise.reps);
      return {
        name: displayName(state, exercise),
        sets: done.length,
        ...(reps !== undefined ? { reps } : {}),
        ...(weights.length ? { weightKg: Math.round((Math.max(...weights) / LB_PER_KG) * 10) / 10 } : {}),
      };
    })
    .filter((exercise): exercise is NonNullable<typeof exercise> => exercise !== null);
  if (exercises.length === 0) return null;
  const durationMin = sessionMinutes(state, now);
  const calories = sessionBurn(workout, durationMin);
  const notes = plan
    .filter((exercise) => state.notes[exercise.id]?.trim())
    .map((exercise) => `${displayName(state, exercise)}: ${state.notes[exercise.id].trim()}`)
    .join("\n");
  return {
    id: `live-${workout.id}-${now}`,
    name: workout.title,
    category: workout.workoutType,
    durationMin,
    ...(calories !== undefined ? { calories } : {}),
    source: "database",
    loggedAt: new Date(now).toISOString(),
    exercises,
    ...(notes ? { notes } : {}),
  };
}

export function formatClock(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

const SESSION_PREFIX = "fuelwell-live-session-v1";

export function sessionStorageKey(scope: string, workoutId: string) {
  return `${SESSION_PREFIX}:${scope}:${workoutId}`;
}

/** A session untouched for this long was abandoned, not paused mid-workout. */
export const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

export function lastActivity(state: SessionState) {
  return Math.max(state.startedAt, state.pausedAt ?? 0, ...Object.values(state.sets).map((set) => set.at));
}

export function isStale(state: SessionState, now: number) {
  return now - lastActivity(state) > STALE_AFTER_MS;
}

export function readSession(key: string, now = Date.now()): SessionState | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as SessionState | null;
    if (!parsed || typeof parsed.startedAt !== "number" || !parsed.sets) return null;
    const state = { ...newSession(parsed.startedAt), ...parsed };
    if (isStale(state, now)) {
      window.localStorage.removeItem(key);
      return null;
    }
    return state;
  } catch {
    return null;
  }
}

export function writeSession(key: string, state: SessionState | null) {
  if (typeof window === "undefined") return;
  try {
    if (state) window.localStorage.setItem(key, JSON.stringify(state));
    else window.localStorage.removeItem(key);
  } catch {
    // A full or blocked store only loses resume-after-reload; the session itself keeps running.
  }
}
