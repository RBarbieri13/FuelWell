import { describe, expect, it } from "vitest";
import { parseTyped } from "@/components/patterns/stepper-logic";
import { searchActivities } from "@/components/workouts/log-activity-card";
import { buildSessionEntry, markSet, newSession, plannedReps, repsFor, setReps, type SessionWorkout } from "@/lib/workout-session";

describe("typed stepper value (decision G)", () => {
  it("clamps to the bounds without snapping to a coarse step", () => {
    expect(parseTyped("42", { min: 0, max: 600, step: 5 })).toBe(42);
    expect(parseTyped("1234", { min: 0, max: 5000, step: 10 })).toBe(1234);
    expect(parseTyped("900", { min: 1, max: 600 })).toBe(600);
    expect(parseTyped("0", { min: 1, max: 600 })).toBe(1);
  });

  it("keeps the step's precision and reads a comma decimal", () => {
    expect(parseTyped("7,5", { min: 0, max: 14, step: 0.25 })).toBe(7.5);
    expect(parseTyped("7.333", { min: 0, max: 14, step: 0.25 })).toBe(7.33);
  });

  it("returns null for empty or non-numeric text, so the old value stays", () => {
    expect(parseTyped("", { min: 0 })).toBeNull();
    expect(parseTyped("abc", { min: 0 })).toBeNull();
  });
});

const workout: SessionWorkout = { id: "w", title: "Push", duration: "30 min", workoutType: "Strength", estimatedBurn: "200 kcal" };
const press = { id: "a", name: "Press", target: "", sets: 3, reps: "8-10", time: "", rest: "60 sec", notes: "", graphicHint: "" };

describe("per-set reps in a live session (decision H)", () => {
  it("reads the plan's figure, then carries a changed set forward", () => {
    let state = newSession(0);
    expect(plannedReps("8-10")).toBe(8);
    expect(plannedReps("steady")).toBeUndefined();
    expect(repsFor(state, press, 0)).toBe(8);

    state = setReps(state, "a", 0, 10);
    state = markSet(state, press, 0, 1000, { lastSet: false });
    expect(state.sets["a#0"].reps).toBe(10);
    expect(repsFor(state, press, 1)).toBe(10);

    state = setReps(state, "a", 1, 6);
    state = markSet(state, press, 1, 2000, { lastSet: false });
    expect(state.sets["a#1"].reps).toBe(6);
  });

  it("logs the average reps of the sets done", () => {
    let state = newSession(0);
    state = setReps(state, "a", 0, 10);
    state = markSet(state, press, 0, 60_000, { lastSet: false });
    state = setReps(state, "a", 1, 7);
    state = markSet(state, press, 1, 120_000, { lastSet: false });
    const entry = buildSessionEntry({ workout, plan: [press], state, now: 300_000 });
    expect(entry?.exercises?.[0]).toMatchObject({ sets: 2, reps: 9 });
  });

  it("an untouched set logs the plan's reps", () => {
    const state = markSet(newSession(0), press, 0, 60_000, { lastSet: false });
    const entry = buildSessionEntry({ workout, plan: [press], state, now: 300_000 });
    expect(entry?.exercises?.[0].reps).toBe(8);
  });
});

describe("Add sheet search (WKT-06)", () => {
  const labels = (query: string) => searchActivities(query).map((option) => option.label);

  it("finds by start, by word, any case", () => {
    expect(labels("swim")[0]).toBe("Swimming");
    expect(labels("YOGA")).toContain("Yoga / mobility");
    expect(labels("mobility")).toContain("Yoga / mobility");
    expect(labels("walk")).toEqual(expect.arrayContaining(["Walking", "Golf, walking"]));
    expect(labels("walk")[0]).toBe("Walking");
  });

  it("takes a one-letter typo", () => {
    expect(labels("swiming")).toContain("Swimming");
    expect(labels("pilaets")).toEqual([]);
    expect(labels("bikng")).toContain("Biking");
  });

  it("returns nothing for empty or unknown text", () => {
    expect(labels("  ")).toEqual([]);
    expect(labels("zzzz")).toEqual([]);
  });
});
