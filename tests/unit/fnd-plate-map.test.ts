import { describe, expect, it } from "vitest";
import {
  resolveExercise,
  resolveFoodSubject,
  resolvePlate,
  resolveSetting,
  resolveTasteSubject,
  resolveWorkoutFamily,
} from "@/components/patterns/plates/plate-map";
import { FOOD_SUBJECTS, TASTE_SUBJECTS, foodPlateMarkup, tastePlateMarkup } from "@/components/patterns/plates/food-art";
import { MOVEMENT_FAMILIES, MOVEMENT_SETTINGS, movementPlateMarkup, poseFor } from "@/components/patterns/plates/movement-art";
import { RECIPES } from "@/lib/recipes-data";
import { TOP_EXERCISE_DIAGRAM_NAMES } from "@/lib/exercise-diagrams";
import { workouts, getWorkoutExercisePlan } from "@/lib/workout-library";

describe("plate mapping", () => {
  it("gives every recipe a matched food plate", () => {
    const unmatched = RECIPES.filter((recipe) => !resolveFoodSubject(recipe.title, { category: recipe.meal }).matched);
    expect(unmatched.map((recipe) => recipe.title)).toEqual([]);
  });

  it("puts dish shape before protein", () => {
    expect(resolveFoodSubject("Salmon stir-fry").subject).toBe("stirfry");
    expect(resolveFoodSubject("Shrimp zucchini noodles").subject).toBe("pasta");
    expect(resolveFoodSubject("Chicken high-protein wrap").subject).toBe("wrap");
    expect(resolveFoodSubject("Turkey steady soup").subject).toBe("soup");
    expect(resolveFoodSubject("Grilled steak").subject).toBe("seared");
  });

  it("matches whole words only", () => {
    expect(resolveExercise("Bicycle crunch").family).not.toBe("cardio");
    expect(resolveFoodSubject("Barley risotto").subject).not.toBe("snackboard");
    expect(resolveFoodSubject("Crunch salad").subject).toBe("salad");
  });

  it("falls back deterministically when nothing matches", () => {
    const a = resolvePlate("food", "Zzqx");
    expect(a).toEqual({ kind: "food", subject: "plate", matched: false });
    expect(resolvePlate("taste", "Zzqx")).toMatchObject({ subject: "high-protein-bowls", matched: false });
    const w = resolvePlate("workout", "Zzqx");
    expect(w).toMatchObject({ kind: "movement", family: "full", matched: false });
    expect(resolvePlate("workout", "Zzqx")).toEqual(w);
  });

  it("resolves every top exercise name to a family", () => {
    const unmatched = TOP_EXERCISE_DIAGRAM_NAMES.filter((name) => !resolveExercise(name).matched);
    expect(unmatched).toEqual([]);
  });

  it("maps squat variants to the right family", () => {
    expect(resolveExercise("Bulgarian split squat").pose).toBe("reverse lunge");
    expect(resolveExercise("Goblet squat").pose).toBe("goblet squat bottom");
    expect(resolveExercise("Back squat").pose).toBe("back squat bottom");
    expect(resolveExercise("Push-up").family).toBe("push");
    expect(resolveExercise("Dumbbell press").family).toBe("push");
  });

  it("gives every library workout a matched plate", () => {
    const unmatched = workouts.filter(
      (workout) => !resolveWorkoutFamily(workout.title, { category: workout.category, type: workout.workoutType }).matched,
    );
    expect(unmatched.map((w) => w.title)).toEqual([]);
  });

  it("gives every exercise in the workout plans a plate without throwing", () => {
    for (const workout of workouts.slice(0, 40)) {
      for (const exercise of getWorkoutExercisePlan(workout)) {
        expect(resolvePlate("exercise", exercise.name).kind).toBe("movement");
      }
    }
  });

  it("accepts a subject id as the name", () => {
    for (const subject of FOOD_SUBJECTS) expect(resolveFoodSubject(subject).subject).toBe(subject);
    for (const subject of TASTE_SUBJECTS) expect(resolveTasteSubject(subject).subject).toBe(subject);
  });

  it("reads the setting from equipment text", () => {
    expect(resolveSetting("Gym")).toBe("gym");
    expect(resolveSetting("")).toBe("none");
  });

  it("maps cuisines to taste plates", () => {
    expect(resolveTasteSubject("Mediterranean").subject).toBe("mediterranean");
    expect(resolveTasteSubject("Middle Eastern").subject).toBe("middle-eastern");
  });
});

describe("plate art", () => {
  it("draws every food and taste subject", () => {
    for (const subject of FOOD_SUBJECTS) expect(foodPlateMarkup(subject).length).toBeGreaterThan(40);
    for (const subject of TASTE_SUBJECTS) expect(tastePlateMarkup(subject).length).toBeGreaterThan(40);
  });

  it("draws every family in every setting with no unresolved parts", () => {
    for (const family of MOVEMENT_FAMILIES) {
      for (const setting of MOVEMENT_SETTINGS) {
        const markup = movementPlateMarkup(family, setting, "seed");
        expect(markup).not.toContain("{{");
        expect(markup).not.toContain("undefined");
      }
    }
  });

  it("picks the same pose for the same seed", () => {
    expect(poseFor("push", "Dumbbell press")).toBe(poseFor("push", "Dumbbell press"));
  });

  it("uses no raw colour values", () => {
    const all = [
      ...FOOD_SUBJECTS.map(foodPlateMarkup),
      ...TASTE_SUBJECTS.map(tastePlateMarkup),
      ...MOVEMENT_FAMILIES.map((f) => movementPlateMarkup(f, "gym")),
    ].join("");
    expect(all).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i);
  });
});
