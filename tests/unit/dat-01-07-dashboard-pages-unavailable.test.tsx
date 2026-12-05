import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TARGETS } from "@/lib/fuelwell-data";

type Result = { data: unknown; error: { code?: string } | null };

const state = vi.hoisted(() => ({
  results: {} as Record<string, { data: unknown; error: { code?: string } | null }>,
  tables: [] as string[],
  mealsThrow: false,
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined }),
}));

function query(table: string) {
  state.tables.push(table);
  const result = async () => state.results[table] ?? { data: null, error: null };
  const builder = { select: () => builder, eq: () => builder, single: result, maybeSingle: result };
  return builder;
}

vi.mock("@/lib/app-identity", () => ({
  resolveAppIdentity: async () => ({ mode: "authenticated", user: { id: "user-1" }, supabase: { from: query } }),
}));
vi.mock("@/lib/day-log-repository", () => ({
  loadDayMeals: async () => {
    if (state.mealsThrow) throw new Error("meals read failed");
    return [];
  },
}));

const { default: DashboardPage } = await import("@/app/app/dashboard/page");
const { default: ScorePage } = await import("@/app/app/dashboard/score/page");
const { default: NutritionPage } = await import("@/app/app/nutrition/page");
const { default: DailyReviewPage } = await import("@/app/app/daily-review/page");
const { default: ProgressPage } = await import("@/app/app/progress/page");
const { DashboardUnavailable } = await import("@/app/app/dashboard/dashboard-unavailable");
const { DashboardClient } = await import("@/app/app/dashboard/dashboard-client");

const profile = { calorie_target: 1800, protein_target: 140, carbs_target: 180, fat_target: 60, goal: "lose" };
const ok = (data: unknown): Result => ({ data, error: null });
const down: Result = { data: null, error: { code: "57P01" } };

const pages = [
  { name: "Today", Page: DashboardPage, readsLog: true, title: "Today is unavailable" },
  { name: "score", Page: ScorePage, readsLog: true, title: "Today is unavailable" },
  { name: "nutrition", Page: NutritionPage, readsLog: false, title: "Today is unavailable" },
  { name: "daily review", Page: DailyReviewPage, readsLog: false, title: "Today is unavailable" },
  { name: "progress", Page: ProgressPage, readsLog: false, title: "Progress is unavailable" },
] as const;

async function load(Page: () => Promise<ReactElement>) {
  const element = await Page();
  expect(isValidElement(element)).toBe(true);
  return element;
}

function text(html: string) {
  return html.replace(/<[^>]+>/g, " ");
}

function expectUnavailable(element: ReactElement, title = "Today is unavailable") {
  expect(element.type).toBe(DashboardUnavailable);
  const html = renderToStaticMarkup(element);
  expect(html).toContain(title);
  expect(html).toContain("Try again");
  // No target, total or score: the card carries no number at all.
  expect(text(html)).not.toMatch(/\d/);
  expect(html).not.toContain(String(DEFAULT_TARGETS.calories));
  expect(html).not.toContain(String(profile.calorie_target));
}

function targetsOf(element: ReactElement) {
  return (element.props as { targets?: { calories: number } }).targets;
}

describe("dashboard pages on a failed read", () => {
  beforeEach(() => {
    state.results = { profiles: ok(profile), daily_logs: ok(null), goal_plans: ok(null), integration_daily_summaries: ok(null) };
    state.tables = [];
    state.mealsThrow = false;
  });

  for (const { name, Page, readsLog, title } of pages) {
    it(`${name} loads the profile targets when every read succeeds`, async () => {
      const element = await load(Page);
      expect(element.type).not.toBe(DashboardUnavailable);
      if (name === "score") {
        const html = renderToStaticMarkup(element);
        expect(html).toContain("Health score detail");
        expect(html).not.toContain("Today is unavailable");
      } else {
        expect(targetsOf(element)?.calories).toBe(profile.calorie_target);
      }
    });

    it(`${name} still loads default targets for a new account with no profile row`, async () => {
      state.results.profiles = { data: null, error: { code: "PGRST116" } };
      const element = await load(Page);
      expect(element.type).not.toBe(DashboardUnavailable);
      if (name !== "score") expect(targetsOf(element)?.calories).toBe(DEFAULT_TARGETS.calories);
    });

    it(`${name} shows the unavailable card and no targets when the profiles read fails`, async () => {
      state.results.profiles = down;
      expectUnavailable(await load(Page), title);
      expect(state.tables).not.toContain("goal_plans");
    });

    if (readsLog) {
      it(`${name} shows the unavailable card and no totals when the daily_logs read fails`, async () => {
        state.results.daily_logs = down;
        expectUnavailable(await load(Page), title);
        expect(state.tables).not.toContain("goal_plans");
      });
    }

    it(`${name} shows the unavailable card when the goal_plans read fails`, async () => {
      state.results.goal_plans = down;
      expectUnavailable(await load(Page), title);
      expect(state.tables).toContain("goal_plans");
    });

    it(`${name} keeps loading when only the optional Garmin read fails`, async () => {
      state.results.integration_daily_summaries = down;
      const element = await load(Page);
      expect(element.type).not.toBe(DashboardUnavailable);
    });
  }

  it("Today tells the user that device activity is missing when the Garmin read fails", async () => {
    state.results.integration_daily_summaries = down;
    const element = await load(DashboardPage);
    expect((element.props as { activityUnavailable?: boolean }).activityUnavailable).toBe(true);
  });

  it("Today shows no activity notice when the Garmin read succeeds", async () => {
    const element = await load(DashboardPage);
    expect((element.props as { activityUnavailable?: boolean }).activityUnavailable).toBe(false);
  });

  it("Today rejects when the meals read throws, so the segment error boundary shows the card", async () => {
    state.mealsThrow = true;
    await expect(DashboardPage()).rejects.toThrow("meals read failed");
  });

  it("Today renders the one-line activity notice only when the page flags Garmin unavailable", () => {
    const notice = "Activity from your connected device is unavailable";
    const props = {
      scope: "user-1", serverToday: "2026-12-05", history: { kind: "account" as const, days: [] },
      displayName: "Sam", targets: { ...DEFAULT_TARGETS }, fallbackTotals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      meals: [], onboardingComplete: true, goal: "lose", dietaryPreference: "none", allergies: [],
    };
    expect(renderToStaticMarkup(<DashboardClient {...props} activityUnavailable />)).toContain(notice);
    expect(renderToStaticMarkup(<DashboardClient {...props} />)).not.toContain(notice);
  });
});
