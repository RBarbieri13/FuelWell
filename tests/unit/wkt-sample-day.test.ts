import { describe, expect, it } from "vitest";
import { resolveActivitySource } from "@/components/daily-detail/activity-source";
import { baseActivityLog, buildActivityLog, dayActivityInputs, daySteps } from "@/components/daily-detail/activity-log";
import { buildTimeline, nowIndex } from "@/components/movement/timeline-view";
import { readinessBasis } from "@/components/movement/use-readiness";
import { buildScoreContributors, EMPTY_TOTALS, SAMPLE_TARGETS } from "@/lib/fuelwell-data";
import { buildPreviewGarminSummary } from "@/lib/goal-context";

const persistence = { mode: "preview" as const, userId: null };

describe("one sample day", () => {
  it("gives a new preview user no sample activity, steps or rows", () => {
    const source = resolveActivitySource({ preview: true, owner: null, persistence, workouts: [], newPreviewUser: true });
    expect(source.includeSamples).toBe(false);
    expect(buildActivityLog(source)).toEqual([]);
    expect(daySteps(source)).toBeNull();
    expect(dayActivityInputs(source)).toMatchObject({ count: 0, minutes: 0, steps: null });
    expect(buildTimeline({ meals: [], records: buildActivityLog(source), workouts: [], nowMinutes: 17 * 60 })).toEqual([]);
  });

  it("keeps the sample day for the default sample user", () => {
    const source = resolveActivitySource({ preview: true, owner: null, persistence, workouts: [] });
    expect(source.includeSamples).toBe(true);
    expect(buildActivityLog(source).map((record) => record.title)).toEqual(["Morning walk", "Zone 2 ride", "Mobility reset"]);
  });

  it("shows the same walk, plans and steps on Timeline, Totals and Today", () => {
    const source = resolveActivitySource({ preview: true, owner: null, persistence, workouts: [] });
    const records = buildActivityLog(source);
    const timeline = buildTimeline({ meals: [], records, workouts: [], nowMinutes: 9 * 60 });
    expect(timeline.map((entry) => entry.title)).toEqual(records.map((record) => record.title));
    const walkSteps = baseActivityLog[0].items.find((item) => item.label === "Steps")?.value;
    const steps = daySteps(source);
    expect(steps?.steps.toLocaleString("en-US")).toBe(walkSteps);
    const today = buildScoreContributors(EMPTY_TOTALS, SAMPLE_TARGETS, 0, {
      activity: { ...dayActivityInputs(source), steps: steps?.steps },
    }).find((contributor) => contributor.key === "activity");
    expect(today?.status).toContain("24 min logged");
    expect(today?.status).toContain("2.8k steps");
  });

  it("uses the Garmin preview sample's steps and says connected on Today", () => {
    const source = resolveActivitySource({ preview: true, owner: null, persistence, workouts: [] });
    const garmin = buildPreviewGarminSummary("2026-12-05");
    const steps = daySteps(source, garmin);
    expect(steps).toMatchObject({ steps: 8200, origin: "device" });
    const contributors = buildScoreContributors(EMPTY_TOTALS, SAMPLE_TARGETS, 0, {
      activity: { count: 1, minutes: 24, steps: steps?.steps, connectedLabel: garmin.sourceLabel },
      recovery: { sleepLabel: "7h 12m", connectedLabel: garmin.sourceLabel },
    });
    expect(contributors.find((item) => item.key === "activity")?.status).toBe("24 min logged · 8.2k steps · connected");
    expect(contributors.find((item) => item.key === "recovery")?.status).toBe("7h 12m sleep · connected");
    expect(buildScoreContributors(EMPTY_TOTALS, SAMPLE_TARGETS, 0, { activity: { count: 0, minutes: 0, connectedLabel: garmin.sourceLabel } })[1].status).toBe(
      "Garmin preview sample, connected",
    );
  });

  it("stops saying No wearable connected once a workout is logged", () => {
    const [, activity] = buildScoreContributors(EMPTY_TOTALS, SAMPLE_TARGETS, 0, { activity: { count: 1, minutes: 30 } });
    expect(activity.status).toBe("30 min logged");
    const [, none] = buildScoreContributors(EMPTY_TOTALS, SAMPLE_TARGETS, 0);
    expect(none.status).toBe("No wearable connected");
  });
});

describe("timeline NOW line", () => {
  it("puts a 5:30 PM plan above a 5:39 PM now", () => {
    const source = resolveActivitySource({ preview: true, owner: null, persistence, workouts: [] });
    const timeline = buildTimeline({ meals: [], records: buildActivityLog(source), workouts: [], nowMinutes: 17 * 60 + 39 });
    const at = nowIndex(timeline, 17 * 60 + 39);
    expect(timeline[at - 1].title).toBe("Zone 2 ride");
    expect(timeline[at].title).toBe("Mobility reset");
  });

  it("adds a lunch gap only after lunchtime with meals and no lunch", () => {
    const meal = { id: "b", mealType: "breakfast" as const, name: "Oats", loggedAt: "2026-12-05T07:20:00", items: [] };
    expect(buildTimeline({ meals: [meal], records: [], workouts: [], nowMinutes: 11 * 60 }).some((entry) => entry.id === "lunch-gap")).toBe(false);
    expect(buildTimeline({ meals: [meal], records: [], workouts: [], nowMinutes: 14 * 60 }).some((entry) => entry.id === "lunch-gap")).toBe(true);
  });
});

describe("readiness basis", () => {
  it("always calls the score an estimate and names its inputs", () => {
    expect(readinessBasis({ sleepMinutes: 480, bottles: 3, soreness: {} }, "entered", false, null)).toBe(
      "Estimate from sleep and water. Not a medical measure.",
    );
    expect(readinessBasis({ sleepMinutes: 432 }, "wearable", false, "Garmin preview sample")).toContain("sleep from Garmin preview sample");
    expect(readinessBasis({}, null, false, null)).toBeNull();
  });
});
