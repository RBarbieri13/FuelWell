import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WorkoutEntry } from "@/lib/coach/types";
import { resolveActivitySource } from "@/components/daily-detail/activity-source";
import { CalorieBalanceChart } from "@/components/daily-detail/calorie-balance-chart";
import { DEFAULT_TARGETS, type MealRecord } from "@/lib/fuelwell-data";
import { FitnessDetailSurface } from "@/components/daily-detail/detail-surfaces";

const state = vi.hoisted(() => ({
  preview: false,
  owner: "owner-a" as string | null,
  loadedOwner: "owner-a",
  workouts: [] as unknown[],
}));
vi.mock("@/components/auth/preview-identity", () => ({
  usePreviewIdentity: () => state.preview,
  useSessionOwner: () => (state.preview ? null : state.owner),
}));
vi.mock("@/lib/use-workout-log", () => ({
  useWorkoutLog: () => ({
    persistence: {
      mode: state.preview ? "preview" : "authenticated",
      userId: state.preview ? null : state.loadedOwner,
      status: "saved",
      error: null,
    },
    workouts: state.workouts,
    addWorkout: async () => ({ ok: true }),
    updateWorkout: async () => ({ ok: true }),
    removeWorkout: async () => ({ ok: true }),
  }),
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

const authenticated = { mode: "authenticated", userId: "owner-a" } as const;

describe("resolveActivitySource", () => {
  it("signed-in with no persisted workouts gets no samples", () => {
    expect(
      resolveActivitySource({ preview: false, owner: "owner-a", persistence: authenticated, workouts: [] })
    ).toEqual({ workouts: [], includeSamples: false });
  });

  it("signed-in with persisted workouts gets only those workouts and no samples", () => {
    expect(
      resolveActivitySource({ preview: false, owner: "owner-a", persistence: authenticated, workouts: [saved] })
    ).toEqual({ workouts: [saved], includeSamples: false });
  });

  it("signed-in drops workouts loaded for a different account", () => {
    expect(
      resolveActivitySource({ preview: false, owner: "owner-b", persistence: authenticated, workouts: [saved] })
    ).toEqual({ workouts: [], includeSamples: false });
  });

  it("signed-in drops workouts before the log has loaded", () => {
    expect(
      resolveActivitySource({
        preview: false,
        owner: "owner-a",
        persistence: { mode: "unknown", userId: null },
        workouts: [saved],
      })
    ).toEqual({ workouts: [], includeSamples: false });
  });

  it("preview keeps the samples beside its own workouts", () => {
    expect(
      resolveActivitySource({
        preview: true,
        owner: null,
        persistence: { mode: "preview", userId: null },
        workouts: [saved],
      })
    ).toEqual({ workouts: [saved], includeSamples: true });
  });
});

describe("Fitness detail surface", () => {
  const render = () => renderToStaticMarkup(createElement(FitnessDetailSurface));

  it("shows an honest empty state, not sample activity, for an empty signed-in account", () => {
    state.preview = false;
    state.workouts = [];
    const html = render();
    expect(html).not.toContain("Morning walk");
    expect(html).not.toContain("Zone 2 ride");
    expect(html).not.toContain("Mobility reset");
    expect(html).toContain("No activity logged today.");
  });

  it("shows only the signed-in account's own activity", () => {
    state.preview = false;
    state.workouts = [saved];
    const html = render();
    expect(html).toContain("My saved ride");
    expect(html).not.toContain("Morning walk");
    expect(html).not.toContain("No activity logged today.");
  });

  it("keeps the sample activities for the preview user", () => {
    state.preview = true;
    state.workouts = [];
    const html = render();
    expect(html).toContain("Morning walk");
    expect(html).toContain("Zone 2 ride");
    expect(html).toContain("Mobility reset");
  });
});

describe("Energy ledger chart", () => {
  const meals = [
    {
      id: "m1",
      type: "breakfast",
      time: "8:00 AM",
      items: [{ id: "i1", name: "Oats", calories: 300, protein: 10, carbs: 50, fat: 5, serving: "1 cup" }],
    },
  ] as unknown as MealRecord[];
  const render = (includeSamples: boolean) =>
    renderToStaticMarkup(
      createElement(CalorieBalanceChart, { meals, targets: DEFAULT_TARGETS, includeSamples })
    );

  it("draws only today for a signed-in account, with no invented activity", () => {
    const html = render(false);
    expect(html).toContain(">Today<");
    expect(html).not.toMatch(/>(Mon|Tue|Wed|Thu|Fri|Sat|Sun)</);
    expect(html).not.toContain("Morning walk");
  });

  it("keeps the synthetic history for the preview user", () => {
    expect(render(true)).toMatch(/>(Mon|Tue|Wed|Thu|Fri|Sat|Sun)</);
  });
});
