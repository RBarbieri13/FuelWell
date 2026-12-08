import { describe, expect, it } from "vitest";
import {
  buildSessionEntry,
  currentPosition,
  doneCount,
  elapsedMs,
  markSet,
  minutesLeft,
  newSession,
  pause,
  isStale,
  restLeft,
  restSeconds,
  resume,
  totalSets,
  unmarkSet,
  type SessionWorkout,
} from "@/lib/workout-session";
import { computeReadiness, SAMPLE_RECOVERY, bottlesFromMl, formatSleep } from "@/lib/recovery";
import { formatSteps, stepsToday } from "@/lib/workout-estimates";
import { getWorkoutById, getWorkoutExercisePlan, getWorkoutPlanBlocks, exerciseMuscles } from "@/lib/workout-library";

const workout: SessionWorkout = {
  id: "upper-push-base",
  title: "Upper push base",
  duration: "38 min",
  workoutType: "Strength",
  estimatedBurn: "190-260 kcal",
};
const plan = [
  { id: "a", name: "Dumbbell press", target: "", sets: 3, reps: "8-10", time: "", rest: "45-60 sec", notes: "", graphicHint: "" },
  { id: "b", name: "Incline press", target: "", sets: 3, reps: "12-15", time: "", rest: "45-60 sec", notes: "", graphicHint: "" },
];
const timed = [
  { id: "w", name: "Warm-up walk", target: "", sets: 1, reps: "steady", time: "8 min", rest: "as needed", notes: "", graphicHint: "" },
];

describe("live session (fault 6)", () => {
  it("logs only ticked sets, drops untouched moves and uses real minutes", () => {
    const start = 1_000_000;
    let state = newSession(start);
    state = { ...state, weights: { a: 40 } };
    state = markSet(state, plan[0], 0, start + 60_000, { lastSet: false });
    state = markSet(state, plan[0], 1, start + 120_000, { lastSet: false });
    const entry = buildSessionEntry({ workout, plan, state, now: start + 12 * 60_000 });
    expect(entry).not.toBeNull();
    expect(entry!.exercises).toEqual([{ name: "Dumbbell press", sets: 2, reps: 8, weightKg: 18.1 }]);
    expect(entry!.durationMin).toBe(12);
    expect(entry!.calories).toBe(Math.round((225 / 38) * 12));
  });

  it("returns nothing to log when no set was ticked", () => {
    expect(buildSessionEntry({ workout, plan, state: newSession(0), now: 600_000 })).toBeNull();
  });

  it("handles timed plans without reps or weight", () => {
    const state = markSet(newSession(0), timed[0], 0, 1000, { lastSet: true });
    const entry = buildSessionEntry({ workout: { ...workout, workoutType: "Cardio" }, plan: timed, state, now: 30_000 });
    expect(entry!.exercises).toEqual([{ name: "Warm-up walk", sets: 1 }]);
    expect(entry!.durationMin).toBe(1);
    expect(state.rest).toBeNull();
  });

  it("finds the current set and counts progress", () => {
    let state = newSession(0);
    expect(currentPosition(state, plan)).toEqual({ exerciseIndex: 0, setIndex: 0 });
    for (let i = 0; i < 3; i += 1) state = markSet(state, plan[0], i, i, { lastSet: i === 2 });
    expect(currentPosition(state, plan)).toEqual({ exerciseIndex: 1, setIndex: 0 });
    expect(doneCount(state, plan)).toBe(3);
    expect(totalSets(plan)).toBe(6);
    expect(minutesLeft(workout, 6, 3)).toBe(19);
    state = unmarkSet(state, "a", 1);
    expect(currentPosition(state, plan)).toEqual({ exerciseIndex: 0, setIndex: 1 });
  });

  it("stops the clock and the rest timer while paused", () => {
    let state = markSet(newSession(0), plan[0], 0, 10_000, { lastSet: false });
    expect(state.rest?.seconds).toBe(60);
    state = pause(state, 20_000);
    expect(elapsedMs(state, 500_000)).toBe(20_000);
    expect(restLeft(state, 500_000)).toBe(50);
    state = resume(state, 100_000);
    expect(elapsedMs(state, 100_000)).toBe(20_000);
    expect(restLeft(state, 105_000)).toBe(45);
  });

  it("treats a session untouched for hours as abandoned", () => {
    const state = markSet(newSession(0), plan[0], 0, 60_000, { lastSet: false });
    expect(isStale(state, 60_000 + 2 * 3_600_000)).toBe(false);
    expect(isStale(state, 60_000 + 4 * 3_600_000)).toBe(true);
  });

  it("reads the top of a rest range", () => {
    expect(restSeconds("45-60 sec")).toBe(60);
    expect(restSeconds("75-90 sec")).toBe(90);
    expect(restSeconds("2 min")).toBe(120);
    expect(restSeconds("as needed")).toBe(0);
  });
});

describe("readiness (fault 8)", () => {
  it("scores the sample inputs at 72 with legs holding it back", () => {
    const readiness = computeReadiness(SAMPLE_RECOVERY)!;
    expect(readiness.score).toBe(72);
    expect(readiness.verdict).toBe("Train, but cap intensity");
    expect(readiness.statement).toBe("Legs are still sore. Strength technique or Zone 2 fits today.");
    expect(readiness.reasons.find((reason) => reason.id === "soreness")?.holdsBack).toBe(true);
  });

  it("shows no score without any input", () => {
    expect(computeReadiness({})).toBeNull();
  });

  it("is high when nothing holds you back", () => {
    const readiness = computeReadiness({ sleepMinutes: 480, sleepQuality: "good", bottles: 3, soreness: { legs: 0 } })!;
    expect(readiness.score).toBe(100);
    expect(readiness.verdict).toBe("Ready to train");
  });

  it("formats sleep and bottles", () => {
    expect(formatSleep(430)).toBe("7h 10m");
    expect(formatSleep(480)).toBe("8h");
    expect(bottlesFromMl(undefined)).toBeUndefined();
    expect(bottlesFromMl(1200)).toBe(2);
  });
});

describe("steps (fault 9)", () => {
  it("reads the wearable summary when it has a count", () => {
    expect(
      stepsToday({ integration: { status: "preview_sample", steps: 8200, sourceLabel: "Garmin preview sample" }, workouts: [] }),
    ).toEqual({ steps: 8200, origin: "device", sourceLabel: "Garmin preview sample" });
  });

  it("estimates from logged walks when disconnected, else returns nothing", () => {
    const walk = { id: "manual-walking-1", name: "Walking", durationMin: 30 };
    expect(stepsToday({ integration: { status: "disconnected" }, workouts: [walk] })?.steps).toBe(3000);
    expect(stepsToday({ workouts: [{ ...walk, distanceMiles: 1.5 }] })?.steps).toBe(3000);
    expect(stepsToday({ workouts: [{ id: "x", name: "Upper push", durationMin: 30 }] })).toBeNull();
    expect(formatSteps(6420)).toBe("6.4k");
    expect(formatSteps(8000)).toBe("8k");
  });
});

describe("plan text matches the moves (WKT-11)", () => {
  it("names the real moves in the main block and each move's own muscles", () => {
    const workout = getWorkoutById("low-impact-strength")!;
    const names = getWorkoutExercisePlan(workout).map((exercise) => exercise.name.toLowerCase());
    const main = getWorkoutPlanBlocks(workout).find((block) => block.main)!;
    expect(main.detail.toLowerCase()).toBe(names.join(", "));
    expect(exerciseMuscles("Dumbbell press")).toBe("Chest, shoulders, triceps");
    expect(exerciseMuscles("Half-kneeling press")).toBe("Shoulders, core");
    expect(exerciseMuscles("Lat pulldown")).not.toMatch(/chest/i);
  });
});
