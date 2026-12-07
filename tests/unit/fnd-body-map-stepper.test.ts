import { describe, expect, it } from "vitest";
import { CATEGORY_GROUPS, MUSCLE_GROUPS, REGIONS, groupSide, muscleGroupsFromText } from "@/components/patterns/body-map-data";
import { clampStep, formatStep, stepForKey } from "@/components/patterns/stepper-logic";
import { workouts, getWorkoutExercisePlan } from "@/lib/workout-library";

describe("body map groups", () => {
  it("reads the workout library's target strings", () => {
    expect(muscleGroupsFromText("Chest, back, shoulders, arms")).toEqual(["chest", "shoulders", "arms", "back"]);
    expect(muscleGroupsFromText("Glutes, hamstrings, quads, calves")).toEqual(["quads", "glutes", "hamstrings", "calves"]);
    expect(muscleGroupsFromText("Core and trunk control")).toEqual(["core"]);
    expect(muscleGroupsFromText(["Upper chest", "Triceps"])).toEqual(["chest", "arms"]);
  });

  it("does not match inside words", () => {
    expect(muscleGroupsFromText("Backpack carry")).toEqual([]);
    expect(muscleGroupsFromText("Armchair stretch")).toEqual([]);
  });

  it("maps every library exercise target to at least one group", () => {
    const targets = new Set(workouts.flatMap((w) => getWorkoutExercisePlan(w).map((e) => e.target)));
    const empty = [...targets].filter((t) => muscleGroupsFromText(t).length === 0 && !/mobility|breath|cardio|aerobic|conditioning|recovery/i.test(t));
    expect(empty).toEqual([]);
  });

  it("covers every workout category", () => {
    for (const category of new Set(workouts.map((w) => w.category))) expect(CATEGORY_GROUPS[category]).toBeDefined();
  });

  it("draws every group on at least one side", () => {
    for (const group of MUSCLE_GROUPS) expect(groupSide(group).length).toBeGreaterThan(0);
    expect(REGIONS.front.every((r) => r.d.startsWith("M"))).toBe(true);
  });
});

describe("stepper logic", () => {
  it("clamps and rounds to the step", () => {
    expect(clampStep(0.1 + 0.2, { step: 0.1 })).toBe(0.3);
    expect(clampStep(13, { min: 1, max: 12 })).toBe(12);
    expect(clampStep(-1, { min: 0 })).toBe(0);
  });

  it("maps keys", () => {
    const b = { min: 1, max: 12, step: 1 };
    expect(stepForKey("ArrowUp", 2, b)).toBe(3);
    expect(stepForKey("ArrowDown", 1, b)).toBe(1);
    expect(stepForKey("PageUp", 2, b)).toBe(12);
    expect(stepForKey("Home", 5, b)).toBe(1);
    expect(stepForKey("End", 5, b)).toBe(12);
    expect(stepForKey("End", 5, { step: 1 })).toBeNull();
    expect(stepForKey("a", 5, b)).toBeNull();
  });

  it("formats with the step's precision", () => {
    expect(formatStep(22.5, 2.5)).toBe("22.5");
    expect(formatStep(25, 2.5)).toBe("25");
    expect(formatStep(3, 1)).toBe("3");
  });
});
