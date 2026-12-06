import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { WorkoutLogPersistence } from "@/lib/use-workout-log";
import { resolveActivityLogState } from "@/components/daily-detail/activity-source";
import { FitnessDetailSurface } from "@/components/daily-detail/detail-surfaces";

const state = vi.hoisted(() => ({
  preview: false,
  owner: "owner-a" as string | null,
  persistence: {} as Record<string, unknown>,
  workouts: [] as unknown[],
}));
vi.mock("@/components/auth/preview-identity", () => ({
  usePreviewIdentity: () => state.preview,
  useSessionOwner: () => (state.preview ? null : state.owner),
}));
vi.mock("@/lib/use-workout-log", () => ({
  useWorkoutLog: () => ({
    persistence: state.persistence,
    workouts: state.workouts,
    addWorkout: async () => ({ ok: true }),
    updateWorkout: async () => ({ ok: true }),
    removeWorkout: async () => ({ ok: true }),
  }),
  initializeWorkoutLog: async () => true,
}));

const saved = {
  id: "entry-1",
  name: "My saved ride",
  category: "Cardio",
  durationMin: 27,
  calories: 200,
  loggedAt: "2026-11-20T16:00:00Z",
  source: "manual",
} as unknown as WorkoutEntry;

type Persistence = Pick<WorkoutLogPersistence, "mode" | "status" | "userId" | "error">;
const loading: Persistence = { mode: "unknown", status: "loading", userId: "owner-a", error: null };
const failed: Persistence = {
  mode: "unknown",
  status: "error",
  userId: "owner-a",
  error: "Workout persistence failed (500).",
};
const loaded: Persistence = { mode: "authenticated", status: "saved", userId: "owner-a", error: null };

describe("resolveActivityLogState", () => {
  const signedIn = (persistence: Persistence, owner: string | null = "owner-a") =>
    resolveActivityLogState({ preview: false, owner, persistence });

  it("is loading while a signed-in log has not loaded", () => {
    expect(signedIn(loading)).toBe("loading");
    expect(signedIn({ ...loading, status: "idle" })).toBe("loading");
  });

  it("is unavailable after the first load failed", () => {
    expect(signedIn(failed)).toBe("unavailable");
  });

  it("is ready once the log loaded for this owner, with or without rows", () => {
    expect(signedIn(loaded)).toBe("ready");
  });

  it("stays ready when a later save fails or a refresh runs", () => {
    expect(signedIn({ ...loaded, status: "error", error: "save failed" })).toBe("ready");
    expect(signedIn({ ...loaded, status: "loading" })).toBe("ready");
  });

  it("is not ready when the loaded log belongs to another account", () => {
    expect(signedIn(loaded, "owner-b")).toBe("loading");
  });

  it("is always ready for the preview sample user", () => {
    expect(
      resolveActivityLogState({ preview: true, owner: null, persistence: loading })
    ).toBe("ready");
  });
});

describe("Fitness detail surface for a signed-in account", () => {
  const render = () => renderToStaticMarkup(createElement(FitnessDetailSurface));

  beforeEach(() => {
    state.preview = false;
    state.owner = "owner-a";
    state.workouts = [];
  });

  it("shows a loading state, not an empty day, while the log loads", () => {
    state.persistence = loading;
    const html = render();
    expect(html).toContain("Loading your activity log...");
    expect(html).not.toContain("Nothing logged yet today");
    expect(html).not.toContain("Pick one and it lands here.");
    expect(html).not.toContain("Active burn");
  });

  it("shows an unavailable message with a retry after a failed load", () => {
    state.persistence = failed;
    state.workouts = [saved];
    const html = render();
    expect(html).toContain("Activity log could not load");
    expect(html).toContain("Try again");
    expect(html).not.toContain("Nothing logged yet today");
    expect(html).not.toContain("My saved ride");
    expect(html).not.toContain("Active burn");
  });

  it("shows the empty state only after a load that returned no rows", () => {
    state.persistence = loaded;
    const html = render();
    expect(html).toContain("Nothing logged yet today");
    expect(html).toContain("Pick one and it lands here.");
    expect(html).not.toContain("Loading your activity log...");
    expect(html).not.toContain("Morning walk");
  });

  it("shows the account's own rows after a load that returned rows", () => {
    state.persistence = loaded;
    state.workouts = [saved];
    const html = render();
    expect(html).toContain("My saved ride");
    expect(html).toContain("Active burn");
    expect(html).not.toContain("Nothing logged yet today");
    expect(html).not.toContain("Morning walk");
  });

  it("still shows the samples to the preview user before the log loads", () => {
    state.preview = true;
    state.persistence = { mode: "unknown", status: "loading", userId: null, error: null };
    const html = render();
    expect(html).toContain("Morning walk");
    expect(html).toContain("Zone 2 ride");
    expect(html).not.toContain("Loading your activity log...");
  });
});
