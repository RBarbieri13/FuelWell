import { describe, expect, it } from "vitest";
import { resolvePlate } from "@/components/patterns/plate";
import {
  FAMILY_LABEL,
  WORKOUT_COUNT,
  resolveWorkout,
  searchWorkouts,
  workouts,
  type WorkoutFamily,
} from "@/lib/workout-library";
import {
  EMPTY_FILTERS,
  QUICK_PICKS,
  describeClash,
  dropOneOptions,
  facetCounts,
  familyCounts,
  filterWorkouts,
  filtersFromParams,
  groupResults,
  isLowRecovery,
  isMinimalEquipment,
  sortWorkouts,
  type WorkoutFilterContext,
} from "@/lib/workout-filters";

const titles = (query: string, limit?: number) => searchWorkouts(query, limit).map((workout) => workout.title);

describe("workout search (fault 13)", () => {
  it("matches whole-word starts, so run no longer finds crunch", () => {
    const hits = titles("run");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((title) => /crunch/i.test(title))).toBe(false);
    expect(hits).not.toContain("Core finisher");
    expect(hits).toContain("Walk-run intervals");
  });

  it("autocompletes partial words", () => {
    expect(titles("mob")[0]).toMatch(/^Mobility/);
    expect(titles("upper pu").slice(0, 5).every((title) => /^Upper pu/.test(title))).toBe(true);
  });

  it("is case-insensitive and tolerates one typo or a swapped pair", () => {
    expect(titles("ZONE 2 RIDE")[0]).toBe("Zone 2 ride");
    expect(titles("uppper pull").join(" ")).toMatch(/Upper pull/);
    expect(titles("zone 2 rdie")[0]).toBe("Zone 2 ride");
    expect(titles("mobilty reset")[0]).toBe("Mobility reset");
  });

  it("falls back to the closest workouts when not every word matches", () => {
    expect(titles("core zzzzqx").length).toBeGreaterThan(0);
    expect(titles("xqzvw")).toEqual([]);
  });

  it("keeps resolveWorkout confident", () => {
    expect(resolveWorkout("zone 2 rdie")?.title).toBe("Zone 2 ride");
    expect(resolveWorkout("xqzvw")).toBeUndefined();
  });

  it("stays fast across the whole library", () => {
    searchWorkouts("warm");
    const started = performance.now();
    for (const query of ["run", "upper pull", "mobilty", "hinge home", "zone 2 rdie"]) searchWorkouts(query);
    expect(performance.now() - started).toBeLessThan(250);
  });
});

describe("workout families and settings (MOV-02, MOV-03)", () => {
  it("keeps the seed gate and gives every workout a family and setting", () => {
    expect(WORKOUT_COUNT).toBeGreaterThanOrEqual(100);
    expect(workouts.every((workout) => workout.family && workout.setting)).toBe(true);
  });

  it("counts each family as the Focus sheet shows", () => {
    expect(familyCounts()).toEqual({
      push: 37,
      pull: 37,
      squat: 37,
      hinge: 37,
      core: 38,
      full: 39,
      cardio: 75,
      mobility: 39,
      recovery: 37,
    });
  });

  it("draws the plate from the same family and setting the filter uses", () => {
    for (const workout of workouts) {
      const spec = resolvePlate("workout", workout.title, {
        category: workout.category,
        type: workout.workoutType,
        setting: workout.setting,
      });
      expect(spec.kind).toBe("movement");
    }
    const labels = Object.keys(FAMILY_LABEL) as WorkoutFamily[];
    expect(labels).toHaveLength(9);
  });
});

describe("workout filters", () => {
  it("narrows across facets and widens within one", () => {
    const pull = filterWorkouts({ ...EMPTY_FILTERS, families: ["pull"] });
    expect(pull).toHaveLength(37);
    const pullOrPush = filterWorkouts({ ...EMPTY_FILTERS, families: ["pull", "push"] });
    expect(pullOrPush).toHaveLength(74);
    const pullShort = filterWorkouts({ ...EMPTY_FILTERS, families: ["pull"], times: ["20-35"] });
    expect(pullShort.length).toBeGreaterThan(0);
    expect(pullShort.length).toBeLessThan(37);
    expect(pullShort.every((workout) => workout.family === "pull")).toBe(true);
  });

  it("counts a facet's choices with the other facets applied", () => {
    const state = { ...EMPTY_FILTERS, families: ["pull" as const], times: ["20-35" as const] };
    const times = facetCounts("times", ["under-20", "20-35", "35-50", "50-plus"] as const, state);
    expect(times["20-35"]).toBe(filterWorkouts(state).length);
    const families = facetCounts("families", ["pull", "cardio"] as const, state);
    expect(families.pull).toBe(filterWorkouts(state).length);
  });

  it("keeps the quick-pick rules the library already used", () => {
    expect(filterWorkouts({ ...EMPTY_FILTERS, times: ["under-20"] })).toHaveLength(
      workouts.filter((workout) => Number.parseInt(workout.duration, 10) < 20).length,
    );
    expect(filterWorkouts({ ...EMPTY_FILTERS, smart: ["minimal-equipment"] })).toHaveLength(
      workouts.filter(isMinimalEquipment).length,
    );
    expect(filterWorkouts({ ...EMPTY_FILTERS, smart: ["low-recovery"] })).toHaveLength(workouts.filter(isLowRecovery).length);
    expect(QUICK_PICKS.map((pick) => pick.label)).toEqual([
      "Under 20 min",
      "Minimal equipment",
      "Low recovery cost",
      "Coach picks today",
    ]);
  });

  it("uses the coach pick and the user's recent log for the smart filters", () => {
    const context: WorkoutFilterContext = {
      coachIds: new Set(["low-impact-strength", "zone-2-ride"]),
      recentNames: new Set(["incline walk"]),
      recentCategories: new Set(),
    };
    expect(filterWorkouts({ ...EMPTY_FILTERS, smart: ["coach"] }, context).map((w) => w.id)).toEqual([
      "low-impact-strength",
      "zone-2-ride",
    ]);
    expect(filterWorkouts({ ...EMPTY_FILTERS, smart: ["recent"] }, context).map((w) => w.title)).toEqual(["Incline walk"]);
  });

  it("offers the filter to drop with the count it gives back (MOV-13)", () => {
    const state = { ...EMPTY_FILTERS, families: ["pull" as const], times: ["under-20" as const], intensities: ["Hard" as const] };
    expect(filterWorkouts(state)).toHaveLength(0);
    const options = dropOneOptions(state);
    expect(options.map((option) => option.label).sort()).toEqual(["Hard", "Pull", "Under 20"]);
    for (const option of options) {
      const without = { ...state, [option.key]: [] };
      expect(option.count).toBe(filterWorkouts(without).length);
    }
    expect(describeClash(state)).toBe("No hard pull workout under 20 min");
  });

  it("reads the old body and type deep links", () => {
    const state = filtersFromParams({ body: "upper", type: "Strength" });
    expect(state.families).toEqual(["push", "pull"]);
    expect(filterWorkouts(state).every((workout) => workout.category === "upper" && workout.workoutType === "Strength")).toBe(true);
    expect(filterWorkouts(state).some((workout) => workout.id === "upper-push-base")).toBe(true);
  });
});

describe("grouping and sorting (MOV-10, fault 14)", () => {
  it("collapses the 360 generated versions into one card per template", () => {
    const cards = groupResults(workouts);
    expect(cards.filter((card) => card.kind === "group")).toHaveLength(10);
    expect(cards.filter((card) => card.kind === "single")).toHaveLength(16);
    const pull = cards.find((card) => card.kind === "group" && card.templateId === "upper-pull");
    expect(pull && pull.kind === "group" && pull.title).toBe("Upper pull");
    expect(pull && pull.kind === "group" && pull.versions).toHaveLength(36);
  });

  it("leaves a lone matching version as a row", () => {
    const only = workouts.filter((workout) => workout.id === "generated-upper-pull-deload-home");
    expect(groupResults(only)).toEqual([{ kind: "single", key: only[0].id, workout: only[0] }]);
  });

  it("puts the coach pick first for best fit and orders by minutes", () => {
    const context: WorkoutFilterContext = { coachIds: new Set(["recovery-walk"]), recentNames: new Set(), recentCategories: new Set() };
    expect(sortWorkouts(workouts, "best", context)[0].id).toBe("recovery-walk");
    const shortest = sortWorkouts(workouts, "shortest");
    expect(Number.parseInt(shortest[0].duration, 10)).toBeLessThanOrEqual(Number.parseInt(shortest[1].duration, 10));
  });
});
