import { describe, expect, it } from "vitest";
import { getWorkoutExercisePlan, resolveWorkout, searchWorkouts, workoutCandidates } from "@/lib/workout-library";

// The 105 phrases from the MOV verifier's old-versus-new comparison
// (build/scripts/MOV-verify/search-compare*.txt), with the workout Coach's
// strict resolver now picks, or null when it must ask instead.
const RESOLVED: Array<[string, string | null]> = [
  ["run", "Walk-run intervals"],
  ["running", "Walk-run intervals"],
  ["crunch", "Core finisher"],
  ["upper pull", "Upper pull posture"],
  ["uppper pull", "Upper pull posture"],
  ["zone 2 ride", "Zone 2 ride"],
  ["zone 2 rdie", "Zone 2 ride"],
  ["mobility reset", "Mobility reset"],
  ["mobilty", "Mobility reset"],
  ["walk", "Walk-run intervals"],
  ["walking", null],
  ["incline walk", "Incline walk"],
  ["recovery walk", "Recovery walk"],
  ["upper push", "Upper push base"],
  ["push", "Upper push base"],
  ["pull ups", null],
  ["pullups", null],
  ["push ups", "Upper push base"],
  ["pushups", null],
  ["squats", "Lower squat gym builder"],
  ["squat", "Lower squat gym builder"],
  ["deadlift", "Lower squat gym builder"],
  ["rdl", "Lower hinge gym builder"],
  ["romanian deadlift", "Lower squat gym builder"],
  ["lunges", null],
  ["plank", "Core stability gym builder"],
  ["core", "Core anti-rotation"],
  ["abs", "Core finisher"],
  ["hiit", null],
  ["intervals", "Intervals gym builder"],
  ["cycling", null],
  ["bike", "Zone 2 ride"],
  ["ride", "Zone 2 ride"],
  ["yoga", null],
  ["stretching", null],
  ["stretch", "Mobility flow gym builder"],
  ["legs", null],
  ["leg day", "Knee-friendly lower"],
  ["chest", "Upper push base"],
  ["back", "Upper back reset"],
  ["glutes", "Lower hinge strength"],
  ["hamstrings", "Lower hinge strength"],
  ["full body", "Full-body circuit"],
  ["full body circuit", "Full-body circuit"],
  ["low impact strength", "Low-impact strength"],
  ["knee friendly", "Knee-friendly lower"],
  ["hips and ankles", "Hips and ankles reset"],
  ["upper back reset", "Upper back reset"],
  ["hinge home", "Lower hinge home builder"],
  ["bench press", null],
  ["dumbbell", "Upper push gym builder"],
  ["kettlebell", "Core finisher"],
  ["band", "Knee-friendly lower"],
  ["bodyweight", "Minimal-equipment full body"],
  ["cardio", "Zone 2 ride"],
  ["conditioning", "Core finisher"],
  ["rower", "Zone 2 gym builder"],
  ["rowing", null],
  ["swim", null],
  ["jog", null],
  ["5k run", null],
  ["treadmill", "Walk-run intervals"],
  ["elliptical", null],
  ["strength training", "Low-impact strength"],
  ["weights", null],
  ["lifting", "Lower hinge strength"],
  ["arms", null],
  ["biceps", null],
  ["shoulders", "Upper push base"],
  ["mobility flow", "Mobility flow gym builder"],
  ["deload", null],
  ["gym", "Upper push base"],
  ["home workout", "Minimal-equipment full body"],
  ["outdoor", "Walk-run intervals"],
  ["machine", "Upper push gym builder"],
  ["crunches", null],
  ["sit ups", null],
  ["push day", "Upper push base"],
  ["pull day", null],
  ["back day", null],
  ["chest day", "Upper push base"],
  ["shoulder press", "Upper push base"],
  ["tempo run", null],
  ["long run", null],
  ["morning run", null],
  ["run club", null],
  ["hill sprints", null],
  ["sprints", null],
  ["core work", "Core stability gym builder"],
  ["ab circuit", null],
  ["rest day walk", null],
  ["hot yoga", null],
  ["spin class", null],
  ["boxing", null],
  ["band work", "Knee-friendly lower"],
  ["resistance band", null],
  ["band pull aparts", "Upper pull posture"],
  ["face pulls", "Upper pull gym builder"],
  ["goblet squat", "Lower squat gym builder"],
  ["split squat", "Full-body gym builder"],
  ["dead bug", "Core stability gym builder"],
  ["side plank", "Core stability gym builder"],
  ["lat pulldown", "Upper pull gym builder"],
  ["seated cable row", null],
  ["pallof press", "Core stability gym builder"],
];

describe("strict workout resolution for Coach", () => {
  it.each(RESOLVED)("%s resolves to %s", (query, title) => {
    expect(resolveWorkout(query)?.title ?? null).toBe(title);
  });

  it("never resolves a phrase to a workout only through a version word", () => {
    expect(resolveWorkout("crunch")?.title).not.toMatch(/time-crunch/);
    expect(resolveWorkout("deload")).toBeUndefined();
  });

  it("does not turn unrelated runs or classes into a confident library match", () => {
    for (const query of ["5k run", "morning run", "tempo run", "run club", "long run", "spin class", "ab circuit"]) {
      expect(resolveWorkout(query), query).toBeUndefined();
    }
  });

  it("keeps the matches the word-aware search gained", () => {
    expect(resolveWorkout("shoulder press")?.id).toBe("upper-push-base");
    expect(resolveWorkout("band")).toBeDefined();
    expect(resolveWorkout("uppper pull")?.title).toBe("Upper pull posture");
    expect(resolveWorkout("squat")?.family).toBe("squat");
    expect(resolveWorkout("core work")?.family).toBe("core");
    expect(resolveWorkout("face pulls")?.family).toBe("pull");
    expect(resolveWorkout("full body")?.title).toBe("Full-body circuit");
    const split = resolveWorkout("split squat");
    expect(split && getWorkoutExercisePlan(split).some((exercise) => exercise.name === "Split squat")).toBe(true);
  });

  it("offers browse candidates when nothing resolves", () => {
    expect(resolveWorkout("tempo run")).toBeUndefined();
    expect(workoutCandidates("tempo run").map((workout) => workout.title)).toContain("Walk-run intervals");
  });
});

describe("browse search stays word-aware and typo tolerant", () => {
  it("still lists time-crunch versions for crunch and finds runs", () => {
    expect(searchWorkouts("crunch").some((workout) => /time-crunch/.test(workout.title))).toBe(true);
    expect(searchWorkouts("run").map((workout) => workout.title)).toEqual(["Walk-run intervals"]);
    expect(searchWorkouts("uppper pull")[0].title).toBe("Upper pull posture");
  });
});
