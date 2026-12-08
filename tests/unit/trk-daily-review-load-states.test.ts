import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { WorkoutLogPersistence } from "@/lib/use-workout-log";
import { SAMPLE_MEALS, SAMPLE_TARGETS } from "@/lib/fuelwell-data";
import { DailyReviewSurface } from "@/components/daily-detail/detail-surfaces";
import {
  activitySignalsDetail,
  pendingActivityValue,
} from "@/components/daily-detail/activity-source";

const state = vi.hoisted(() => ({
  preview: false,
  owner: "owner-a" as string | null,
  persistence: {} as Record<string, unknown>,
  workouts: [] as unknown[],
  meals: [] as unknown[],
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
  useDayLog: () => ({ meals: state.meals, hydrateDayLog: () => {} }),
  useDayBudget: () => ({ loaded: false, context: null }),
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
    state.meals = [];
  });

  it("shows a loading state, not an empty day, while the log loads", () => {
    state.persistence = loading;
    const html = render();
    expect(html).toContain("Loading your activity log...");
    expect(html).not.toContain("Activity log could not load");
    expect(html).not.toContain("No activity yet today");
  });

  it("shows an unavailable message with a retry after a failed first load", () => {
    state.persistence = failed;
    state.workouts = [saved];
    const html = render();
    expect(html).toContain("Activity log could not load");
    expect(html).toContain("Try again");
    expect(html).not.toContain("Loading your activity log...");
    expect(html).not.toContain("No activity yet today");
    expect(html).not.toContain("My saved ride");
  });

  it("shows the empty state only after a load that returned no rows", () => {
    state.persistence = loaded;
    const html = render();
    expect(html).toContain("No activity yet today");
    expect(html).not.toContain("Loading your activity log...");
    expect(html).not.toContain("Activity log could not load");
  });

  it("shows the account's own rows after a load that returned rows", () => {
    state.persistence = loaded;
    state.workouts = [saved];
    const html = render();
    expect(html).toContain("My saved ride");
    expect(html).not.toContain("No activity yet today");
  });
});

const failedRetry: Persistence = {
  mode: "unknown",
  status: "error",
  userId: "owner-a",
  error: "Workout persistence failed (503).",
};

const visibleText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/\s+/g, " ");

// Each pattern is a figure the page derives from the activity log. While the
// log is unknown none of them may claim a number for today's activity.
const zeroActivityClaims: Array<[string, RegExp]> = [
  ["Active burn tile", /Active burn \d/],
  ["Active burn footnote", /kcal still planned|Nothing else planned/],
  ["Food after activity tile", /Food after activity \d/],
  ["Food after activity burn clause", /minus \d+ burned/],
  ["Activity row", /\d+ done · \d+ planned/],
  ["Fitness log panel header", /\d+ activity signals? counted today/],
  ["Energy ledger empty state", /No energy data yet today\./],
];

describe("Daily review activity figures follow the activity log state", () => {
  const render = () =>
    renderToStaticMarkup(createElement(DailyReviewSurface, { meals: [], targets: SAMPLE_TARGETS }));

  beforeEach(() => {
    state.preview = false;
    state.owner = "owner-a";
    state.workouts = [];
    state.meals = [];
  });

  const notReady: Array<[string, Persistence, string]> = [
    ["while the first load runs", loading, "Loading"],
    ["after a failed first load", failed, "Unknown"],
    ["after a failed retry", failedRetry, "Unknown"],
  ];

  for (const [when, persistence, pending] of notReady) {
    for (const withMeals of [false, true]) {
      it(`states no activity figure ${when}${withMeals ? " with meals logged" : ""}`, () => {
        state.persistence = persistence;
        state.workouts = [saved];
        state.meals = withMeals ? SAMPLE_MEALS : [];
        const html = render();
        const text = visibleText(html);
        for (const [name, claim] of zeroActivityClaims) {
          expect(text, name).not.toMatch(claim);
        }
        expect(text).toContain(`Active burn ${pending}`);
        // NUT-08: with no food logged the page shows two figures, so the
        // Food after activity tile is absent rather than pending.
        if (withMeals) expect(text).toContain(`Food after activity ${pending}`);
        else expect(text).not.toContain("Food after activity");
        // The Activity row states the pending log, as the old Activity entries tile did.
        expect(text).toContain(
          `Activity ${pending === "Loading" ? "Loading activity signals..." : "Activity signals unavailable"}`
        );
        expect(text).toContain(
          pending === "Loading" ? "Loading your energy ledger..." : "Energy ledger unavailable"
        );
        expect(html).not.toContain('aria-label="Ledger window"');
        if (withMeals) expect(text).toMatch(/Food in [\d,]+ \/ [\d,]+ kcal/);
        else expect(text).toContain("Food in — not logged");
        if (pending === "Unknown") expect(text).toContain("Try again");
      });
    }
  }

  it("states a zero-activity day only after a load that returned no rows", () => {
    state.persistence = loaded;
    const text = visibleText(render());
    for (const [name, claim] of zeroActivityClaims) {
      // NUT-08: no food logged, so the Food after activity tile is not drawn.
      if (name === "Active burn footnote" || name.startsWith("Food after activity")) continue;
      expect(text, name).toMatch(claim);
    }
    expect(text).toContain("0 done · 0 planned");
    expect(text).toContain("0 activity signals counted today");
    expect(text).toMatch(/Active burn 0 kcal done/);
    expect(text).not.toContain("Food after activity");
    expect(text).not.toContain("Loading your energy ledger...");
    expect(text).not.toContain("Energy ledger unavailable");
  });

  it("counts the account's own rows after a load that returned rows", () => {
    state.persistence = loaded;
    state.workouts = [saved];
    // Meals logged, so the Food after activity tile is drawn (NUT-08).
    state.meals = SAMPLE_MEALS;
    const html = render();
    const text = visibleText(html);
    expect(text).toContain("1 done · 0 planned");
    expect(text).toContain("1 activity signal counted today");
    expect(text).toMatch(/Active burn 200 kcal done/);
    expect(text).toContain("minus 200 burned");
    expect(text).not.toContain("No energy data yet today.");
    expect(html).toContain('aria-label="Ledger window"');
  });
});

describe("Daily review activity figure decisions", () => {
  it("stands in for an activity figure until the log is ready", () => {
    expect(pendingActivityValue("loading")).toBe("Loading");
    expect(pendingActivityValue("unavailable")).toBe("Unknown");
    expect(pendingActivityValue("ready")).toBeNull();
  });

  it("states a signal count in the panel header only when ready", () => {
    expect(activitySignalsDetail("loading", 0)).toBe("Loading activity signals...");
    expect(activitySignalsDetail("unavailable", 2)).toBe("Activity signals unavailable");
    expect(activitySignalsDetail("ready", 0)).toBe("0 activity signals counted today");
    expect(activitySignalsDetail("ready", 1)).toBe("1 activity signal counted today");
  });
});
