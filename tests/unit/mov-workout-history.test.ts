import { describe, expect, it } from "vitest";
import type { WorkoutEntry } from "@/lib/coach/types";
import { activityTileOrder } from "@/components/workouts/log-activity-card";
import {
  libraryWorkoutFor,
  movedSummary,
  recentDates,
  repeatCandidates,
  weekDates,
  weekStrip,
} from "@/lib/workout-history";

const entry = (name: string, date: string, minutes = 30, hour = 9): WorkoutEntry => ({
  id: `${name}-${date}-${hour}`,
  name,
  category: "Cardio",
  durationMin: minutes,
  loggedAt: `${date}T${String(hour).padStart(2, "0")}:00:00.000Z`,
  source: "manual_activity",
});

describe("week strip (MOV-06)", () => {
  it("runs Monday to Sunday around today", () => {
    expect(weekDates("2026-12-05")).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(weekDates("2026-11-30")[0]).toBe("2026-11-30");
    expect(weekDates("2026-12-06")[6]).toBe("2026-12-06");
  });

  it("marks done days with minutes, today, and future days", () => {
    const strip = weekStrip("2026-12-04", {
      "2026-11-30": [entry("Walking", "2026-11-30", 38)],
      "2026-12-02": [entry("Biking", "2026-12-02", 20), entry("Walking", "2026-12-02", 22)],
    });
    expect(strip.map((day) => day.minutes)).toEqual([38, 0, 42, 0, 0, 0, 0]);
    expect(strip[4]).toMatchObject({ label: "Fri", isToday: true, isFuture: false, done: false });
    expect(strip[5].isFuture).toBe(true);
  });

  it("counts moved days out of days so far, today included", () => {
    const strip = weekStrip("2026-12-04", {
      "2026-11-30": [entry("Walking", "2026-11-30")],
      "2026-12-02": [entry("Walking", "2026-12-02")],
    });
    expect(movedSummary(strip)).toEqual({ moved: 2, sofar: 5 });
  });
});

describe("do it again (MOV-11)", () => {
  it("lists distinct sessions from the last 14 days, newest first", () => {
    const days = {
      "2026-12-05": [entry("Walking", "2026-12-05", 30, 8)],
      "2026-12-03": [entry("Biking", "2026-12-03", 25, 7), entry("walking", "2026-12-03", 40, 9)],
      "2026-11-22": [entry("Rowing", "2026-11-22")],
      "2026-11-21": [entry("Hiking", "2026-11-21")],
    };
    const picks = repeatCandidates("2026-12-05", days);
    expect(picks.map((pick) => pick.entry.name)).toEqual(["Walking", "Biking", "Rowing"]);
    expect(picks[0].lastDate).toBe("2026-12-05");
    expect(recentDates("2026-12-05", 14)[0]).toBe("2026-11-22");
  });

  it("caps the list and links library sessions by exact title", () => {
    const days = {
      "2026-12-05": ["A", "B", "C", "D", "E"].map((name, index) => entry(name, "2026-12-05", 10, index + 1)),
    };
    expect(repeatCandidates("2026-12-05", days)).toHaveLength(4);
    expect(libraryWorkoutFor({ name: "Zone 2 ride" })?.id).toBe("zone-2-ride");
    expect(libraryWorkoutFor({ name: "Walking" })).toBeUndefined();
  });
});

describe("log activity tiles (MOV-09)", () => {
  it("puts recent activities first, then the defaults, five in all", () => {
    expect(activityTileOrder([])).toEqual(["walking", "biking", "strength-training", "running", "swimming"]);
    expect(activityTileOrder(["Rowing", "Walking", "Rowing"])).toEqual([
      "rowing",
      "walking",
      "biking",
      "strength-training",
      "running",
    ]);
    expect(activityTileOrder(["Not an activity"])).toHaveLength(5);
  });
});
