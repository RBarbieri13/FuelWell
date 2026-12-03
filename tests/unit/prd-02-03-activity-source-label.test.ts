import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ActivityPage from "@/app/app/activity/page";
import { activitySourceLabel } from "@/app/app/activity/timeline-source";

const state = vi.hoisted(() => ({ workouts: [] as Array<Record<string, unknown>> }));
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

describe("PRD-02.03 activity timeline source label", () => {
  it("derives the label from the workout source", () => {
    expect(activitySourceLabel({ source: "coach" })).toBe("Logged");
    expect(activitySourceLabel({ source: "database" })).toBe("Logged");
    expect(activitySourceLabel({ source: "manual_activity" })).toBe("Manual");
    expect(activitySourceLabel({ source: "manual_edit" })).toBe("Estimated");
    expect(activitySourceLabel({})).toBe("Estimated");
  });

  it("does not render Logged on a manual or estimated row", () => {
    state.workouts = [
      { id: "a", name: "Hand entered walk", category: "Cardio", durationMin: 20, loggedAt: "2026-11-20T16:00:00Z", source: "manual_activity" },
      { id: "b", name: "Edited ride", category: "Cardio", durationMin: 30, loggedAt: "2026-11-20T17:00:00Z", source: "manual_edit" },
      { id: "c", name: "Coach lift", category: "Strength", durationMin: 40, loggedAt: "2026-11-20T18:00:00Z", source: "coach" },
    ];
    const html = renderToStaticMarkup(createElement(ActivityPage));
    expect(html.match(/>Logged</g)).toHaveLength(1);
    expect(html).toContain(">Manual<");
    expect(html).toContain(">Estimated<");
  });
});
