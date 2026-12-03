import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { WorkoutLogPersistence } from "@/lib/use-workout-log";
import { SAMPLE_TARGETS } from "@/lib/fuelwell-data";
import { DailyReviewSurface } from "@/components/daily-detail/detail-surfaces";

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
vi.mock("@/lib/use-day-log", () => ({
  useDayLog: () => ({ meals: [], hydrateDayLog: () => {} }),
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

describe("Daily review fitness log for a signed-in account", () => {
  const render = () =>
    renderToStaticMarkup(createElement(DailyReviewSurface, { meals: [], targets: SAMPLE_TARGETS }));

  beforeEach(() => {
    state.preview = false;
    state.owner = "owner-a";
    state.workouts = [];
  });

  it("shows a loading state, not an empty day, while the log loads", () => {
    state.persistence = loading;
    const html = render();
    expect(html).toContain("Loading your activity log...");
    expect(html).not.toContain("Activity log could not load");
    expect(html).not.toContain("No activity logged today.");
  });

  it("shows an unavailable message with a retry after a failed first load", () => {
    state.persistence = failed;
    state.workouts = [saved];
    const html = render();
    expect(html).toContain("Activity log could not load");
    expect(html).toContain("Try again");
    expect(html).not.toContain("Loading your activity log...");
    expect(html).not.toContain("No activity logged today.");
    expect(html).not.toContain("My saved ride");
  });

  it("shows the empty state only after a load that returned no rows", () => {
    state.persistence = loaded;
    const html = render();
    expect(html).toContain("No activity logged today.");
    expect(html).not.toContain("Loading your activity log...");
    expect(html).not.toContain("Activity log could not load");
  });

  it("shows the account's own rows after a load that returned rows", () => {
    state.persistence = loaded;
    state.workouts = [saved];
    const html = render();
    expect(html).toContain("My saved ride");
    expect(html).not.toContain("No activity logged today.");
  });
});
