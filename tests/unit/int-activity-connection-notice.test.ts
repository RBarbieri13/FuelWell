import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ActivityPage from "@/app/app/activity/page";
import { activitySignalNotice } from "@/app/app/activity/timeline-source";

const disconnected = { status: "disconnected", sourceLabel: "Garmin Connect" } as const;
const connected = { status: "connected", sourceLabel: "Garmin Connect" } as const;

const store = vi.hoisted(() => ({
  snapshot: {} as { integrationSummary: unknown; integrationLoaded: boolean; persistenceError: string | null },
}));
vi.mock("@/components/auth/preview-identity", () => ({
  usePreviewIdentity: () => false,
  useSessionOwner: () => "owner-a",
}));
vi.mock("@/lib/use-workout-log", () => ({
  useWorkoutLog: () => ({
    persistence: { mode: "authenticated", userId: "owner-a", status: "saved" },
    workouts: [],
  }),
}));
vi.mock("@/lib/use-goal-context", () => ({ useGoalContextStore: () => store.snapshot }));

function pageShowsDisconnected(snapshot: typeof store.snapshot) {
  store.snapshot = snapshot;
  const html = renderToStaticMarkup(createElement(ActivityPage));
  const label = html.includes(">Disconnected<");
  expect(html.includes("No wearable data reaches this timeline.")).toBe(label);
  return label;
}

describe("INT-ACTIVITY-DISCONNECTED-FLASH activity connection notice", () => {
  it("shows nothing while the connection state is not known", () => {
    expect(activitySignalNotice(disconnected, false)).toBeNull();
    expect(activitySignalNotice(undefined, false)).toBeNull();
  });

  it("shows Disconnected once the state is known and not connected", () => {
    expect(activitySignalNotice(disconnected, true)).toEqual({
      label: "Disconnected",
      title: "Garmin Connect",
      detail: "No wearable data reaches this timeline. Burns shown here are estimates from what you log.",
    });
  });

  it("shows nothing once the state is known and connected", () => {
    expect(activitySignalNotice(connected, true)).toBeNull();
  });
});

describe("PRD-02.03 activity page takes the connection state from the goal-context load", () => {
  it("shows no Disconnected notice before the goal context has loaded", () => {
    expect(pageShowsDisconnected({
      integrationSummary: disconnected, integrationLoaded: false, persistenceError: null,
    })).toBe(false);
  });

  it("shows no Disconnected notice when the goal context load failed", () => {
    expect(pageShowsDisconnected({
      integrationSummary: disconnected, integrationLoaded: false,
      persistenceError: "Unable to load goal context: timeout Refresh to retry.",
    })).toBe(false);
  });

  it("shows Disconnected once the load says the signal is not connected", () => {
    expect(pageShowsDisconnected({
      integrationSummary: disconnected, integrationLoaded: true, persistenceError: null,
    })).toBe(true);
  });

  it("keeps Disconnected on screen when a later save fails", () => {
    expect(pageShowsDisconnected({
      integrationSummary: disconnected, integrationLoaded: true,
      persistenceError: "Goal was not saved. Your goal change was rolled back. Try again.",
    })).toBe(true);
  });

  it("shows no notice for a loaded, connected signal, with or without a save error", () => {
    expect(pageShowsDisconnected({
      integrationSummary: connected, integrationLoaded: true, persistenceError: null,
    })).toBe(false);
    expect(pageShowsDisconnected({
      integrationSummary: connected, integrationLoaded: true,
      persistenceError: "Goal was not saved. Your goal change was rolled back. Try again.",
    })).toBe(false);
  });
});
