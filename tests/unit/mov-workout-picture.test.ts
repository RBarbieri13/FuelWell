import { describe, expect, it } from "vitest";
import { poseFor } from "@/components/patterns/plates/movement-art";
import { exercisePhotoUrl } from "@/lib/exercise-diagrams";
import { WORKOUT_FAMILIES, getWorkoutById, workouts, type WorkoutFamily } from "@/lib/workout-library";
import { FAMILY_POSE, leadExercise, workoutPicture } from "@/lib/workout-picture";

const byId = (id: string) => {
  const workout = getWorkoutById(id);
  if (!workout) throw new Error(`missing ${id}`);
  return workout;
};

describe("workout pictures (DECISIONS call 1)", () => {
  it("shows the lead exercise photo for strength families", () => {
    const expected: Partial<Record<WorkoutFamily, string>> = {
      push: "Dumbbell press",
      pull: "One-arm row",
      squat: "Goblet squat",
      hinge: "Romanian deadlift",
      core: "Dead bug",
      full: "Split squat",
    };
    for (const [family, exercise] of Object.entries(expected)) {
      const sample = workouts.find((workout) => workout.family === family)!;
      const picture = workoutPicture(sample);
      expect(picture, family).toMatchObject({ kind: "photo", exercise });
      expect(exercisePhotoUrl(exercise)).toBeDefined();
    }
  });

  it("pictures a hinge day by its hinge even when the plan opens with a squat", () => {
    expect(leadExercise(byId("lower-hinge-strength"))).toBe("Romanian deadlift");
    expect(leadExercise(byId("generated-lower-squat-base-gym"))).toBe("Goblet squat");
  });

  it("draws cardio by its activity: ride, run, row, walk", () => {
    expect(workoutPicture(byId("zone-2-ride"))).toMatchObject({ kind: "plate", family: "cardio", pose: "ride" });
    expect(workoutPicture(byId("walk-run-intervals"))).toMatchObject({ kind: "plate", family: "cardio", pose: "running stride" });
    expect(workoutPicture(byId("incline-walk"))).toMatchObject({ kind: "plate", family: "cardio", pose: "easy walk" });
    expect(workoutPicture(byId("generated-intervals-base-machine"))).toMatchObject({ pose: "row finish" });
    expect(workoutPicture(byId("generated-intervals-base-outdoor"))).toMatchObject({ pose: "running stride" });
    expect(workoutPicture(byId("generated-zone-2-base-gym"))).toMatchObject({ pose: "ride" });
  });

  it("draws mobility and recovery from their own poses", () => {
    expect(workoutPicture(byId("mobility-reset"))).toMatchObject({ kind: "plate", family: "mobility", pose: "low lunge reach" });
    expect(workoutPicture(byId("recovery-walk"))).toMatchObject({ kind: "plate", family: "recovery", pose: "easy walk" });
    expect(workoutPicture(byId("generated-recovery-base-home"))).toMatchObject({ kind: "plate", family: "recovery" });
  });

  it("gives every workout a real pose, the same for versions of one template in one setting", () => {
    for (const workout of workouts) {
      const picture = workoutPicture(workout);
      expect(poseFor(picture.family, picture.pose).name, workout.id).toBe(picture.pose);
      expect(picture.family).toBe(workout.family);
      expect(picture.setting).toBe(workout.setting);
    }
    const versions = workouts.filter((workout) => workout.templateId === "upper-push" && workout.setting === "home");
    expect(new Set(versions.map((workout) => JSON.stringify(workoutPicture(workout)))).size).toBe(1);
  });

  it("names a family tile pose for all nine families, Push as a push-up and Cardio as a ride", () => {
    for (const family of WORKOUT_FAMILIES) expect(poseFor(family, FAMILY_POSE[family]).name).toBe(FAMILY_POSE[family]);
    expect(FAMILY_POSE.push).toBe("push-up");
    expect(FAMILY_POSE.cardio).toBe("ride");
  });
});
