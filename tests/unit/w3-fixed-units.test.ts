import { describe, expect, it } from "vitest";
import { activityFromWorkout, buildActivityLog } from "@/components/daily-detail/activity-log";
import { formatExercise } from "@/components/coach/artifacts/WorkoutLoggedCard";
import type { WorkoutEntry } from "@/lib/coach/types";

const ride: WorkoutEntry = {
  id: "manual-biking-1",
  name: "Biking",
  category: "Cardio",
  durationMin: 30,
  distanceMiles: 5,
  calories: 250,
  loggedAt: "2026-12-07T14:00:00Z",
  source: "manual_activity",
} as WorkoutEntry;

describe("distances and set weights follow the member's unit", () => {
  it("shows a logged distance in miles or kilometres", () => {
    const distance = (unit: "mi" | "km") => activityFromWorkout(ride, unit).items.find((item) => item.label === "Distance")?.value;
    expect(distance("mi")).toBe("5.0 mi");
    expect(distance("km")).toBe("8.0 km");
  });

  it("labels the sample walk in the member's unit", () => {
    const walk = (unit?: "mi" | "km") =>
      buildActivityLog({ workouts: [], includeSamples: true, distanceUnit: unit }).find((record) => record.id === "morning-walk")?.subtitle;
    expect(walk()).toBe("1.4 mi easy");
    expect(walk("km")).toBe("2.3 km easy");
  });

  it("prints Coach set weights in lb or kg", () => {
    expect(formatExercise({ name: "Bench press", sets: 3, reps: 8, weightKg: 60 }, "kg")).toBe("3x8 @ 60 kg");
    expect(formatExercise({ name: "Bench press", sets: 3, reps: 8, weightKg: 60 }, "lb")).toBe("3x8 @ 132 lb");
  });
});
