import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ActivityPage from "@/app/app/activity/page";
import {
  ACTIVITY_SOURCE_LABELS,
  activitySignalNotice,
  activitySource,
  activitySourceLabel,
} from "@/app/app/activity/timeline-source";

const state = vi.hoisted(() => ({
  workouts: [] as Array<Record<string, unknown>>,
  integration: { status: "connected", sourceLabel: "Garmin Connect" } as Record<string, unknown> | undefined,
}));
vi.mock("@/components/auth/preview-identity", () => ({
  usePreviewIdentity: () => false,
  useSessionOwner: () => "owner-a",
}));
vi.mock("@/lib/use-workout-log", () => ({
  useWorkoutLog: () => ({
    persistence: { mode: "authenticated", userId: "owner-a", status: "saved" },
    workouts: state.workouts,
  }),
}));
vi.mock("@/lib/use-goal-context", () => ({
  useGoalContextStore: () => ({ integrationSummary: state.integration }),
}));

const render = () => renderToStaticMarkup(createElement(ActivityPage));

describe("PRD-02.03 activity timeline source label", () => {
  it.each([
    ["coach", undefined, "logged", "Logged"],
    ["coach", 0, "logged", "Logged"],
    ["coach", 210, "logged", "Logged · est. kcal"],
    ["database", undefined, "logged", "Logged"],
    ["database", 0.4, "logged", "Logged"],
    ["database", 180, "logged", "Logged · est. kcal"],
    ["manual_activity", undefined, "manual", "Manual"],
    ["manual_activity", 0, "manual", "Manual"],
    ["manual_activity", 95, "manual", "Manual · est. kcal"],
    ["manual_edit", undefined, "estimated", "Estimated"],
    ["manual_edit", 0, "estimated", "Estimated"],
    ["manual_edit", 300, "estimated", "Estimated"],
    [undefined, undefined, "estimated", "Estimated"],
    [undefined, 150, "estimated", "Estimated"],
    ["wearable", 150, "estimated", "Estimated"],
    ["", 0, "estimated", "Estimated"],
  ])("source %s with calories %s -> %s %s", (source, calories, origin, label) => {
    const workout = { source, calories } as Parameters<typeof activitySource>[0];
    expect(activitySource(workout)).toEqual({ origin, label });
    expect(activitySourceLabel(workout)).toBe(label);
    expect(ACTIVITY_SOURCE_LABELS).toContain(label);
  });

  it("never labels a hand-entered or estimated row Logged, and marks estimated burns", () => {
    state.integration = { status: "connected", sourceLabel: "Garmin Connect" };
    state.workouts = [
      { id: "a", name: "Hand entered walk", category: "Cardio", durationMin: 20, calories: 90, loggedAt: "2026-11-20T16:00:00Z", source: "manual_activity" },
      { id: "b", name: "Edited ride", category: "Cardio", durationMin: 30, calories: 250, loggedAt: "2026-11-20T17:00:00Z", source: "manual_edit" },
      { id: "c", name: "Coach lift", category: "Strength", durationMin: 40, loggedAt: "2026-11-20T18:00:00Z", source: "coach" },
      { id: "d", name: "Library ride", category: "Cardio", durationMin: 30, calories: 240, loggedAt: "2026-11-20T19:00:00Z", source: "database" },
    ];
    const html = render();
    expect(html.match(/>Logged</g)).toHaveLength(1);
    expect(html).toContain(">Logged · est. kcal<");
    expect(html).toContain(">Manual · est. kcal<");
    expect(html).toContain(">Estimated<");
    expect(html).not.toContain(">Manual<");
  });

  it.each([
    [{ status: "connected", sourceLabel: "Garmin Connect" }, false],
    [{ status: "preview_sample", sourceLabel: "Garmin Connect" }, false],
    [{ status: "disconnected", sourceLabel: "Garmin Connect" }, true],
    [{ status: "error", sourceLabel: "Garmin Connect" }, true],
    [{ status: "unknown", sourceLabel: "" }, true],
    [undefined, true],
  ])("integration %j shows the disconnected state: %s", (integration, shown) => {
    const notice = activitySignalNotice(integration as Parameters<typeof activitySignalNotice>[0]);
    expect(notice !== null).toBe(shown);
    if (notice) {
      expect(notice.label).toBe("Disconnected");
      expect(notice.title).toBe((integration as { sourceLabel?: string } | undefined)?.sourceLabel || "Wearable");
    }
    state.integration = integration as Record<string, unknown> | undefined;
    state.workouts = [];
    const html = render();
    expect(html.includes(">Disconnected<")).toBe(shown);
    expect(html.includes("No wearable data reaches this timeline.")).toBe(shown);
  });
});
