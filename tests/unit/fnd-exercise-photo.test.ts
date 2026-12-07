import { describe, expect, it } from "vitest";
import { PHOTO_EXERCISE_NAMES, exercisePhotoUrl, getExerciseDiagram } from "@/lib/exercise-diagrams";

const slug = (name: string) => exercisePhotoUrl(name)?.split("/exercises/")[1];

describe("exercise photo matching", () => {
  it("shows a push-up for Push-up however it is spelled", () => {
    expect(slug("Push-up")).toBe("Pushups/0.jpg");
    expect(slug("push up")).toBe("Pushups/0.jpg");
    expect(slug("Pushup")).toBe("Pushups/0.jpg");
  });

  it("never shows a decline press for dumbbell press or dumbbell bench press", () => {
    for (const name of ["Dumbbell press", "Dumbbell bench press", "dumbbell bench press"]) {
      expect(slug(name)).toBe("Dumbbell_Bench_Press/0.jpg");
      expect(slug(name)?.toLowerCase()).not.toContain("decline");
    }
  });

  it("does not substring-match into a near miss", () => {
    expect(exercisePhotoUrl("Bulgarian split squat")).toBeUndefined();
    expect(exercisePhotoUrl("Single-arm landmine press")).toBeUndefined();
    expect(exercisePhotoUrl("Side plank reach")).toBeUndefined();
  });

  it("uses the checked plank and split squat frames", () => {
    expect(slug("Plank")).toBe("Plank/1.jpg");
    expect(slug("Split squat")).toBe("Split_Squat_with_Dumbbells/1.jpg");
  });

  it("leaves ambiguous names to the drawn plate", () => {
    expect(exercisePhotoUrl("Calf raise")).toBeUndefined();
    expect(exercisePhotoUrl("Dips")).toBeUndefined();
  });

  it("hotlinks every checked photo from the same source", () => {
    expect(PHOTO_EXERCISE_NAMES.length).toBeGreaterThan(40);
    for (const name of PHOTO_EXERCISE_NAMES) {
      expect(exercisePhotoUrl(name)).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\/exercises\/[A-Za-z0-9_\-()]+\/[01]\.jpg$/);
    }
  });

  it("keeps the getExerciseDiagram shape for unmatched names", () => {
    const diagram = getExerciseDiagram("Bulgarian split squat");
    expect(diagram.imageUrl).toBeUndefined();
    expect(diagram.primaryMuscles.length).toBeGreaterThan(0);
    expect(diagram.fallbackLabel).toBeTruthy();
  });
});
