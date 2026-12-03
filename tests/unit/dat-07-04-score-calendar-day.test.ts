import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  zoneCookie: undefined as string | undefined,
  logDates: [] as string[],
  goalDates: [] as string[],
  mealDays: [] as Array<{ date: string; timeZone: string }>,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "fuelwell-time-zone" && state.zoneCookie
        ? { name, value: state.zoneCookie }
        : undefined,
  }),
}));

// Pin the process zone to UTC, as on a hosted server, so the test does not
// depend on the zone of the machine that runs it.
vi.mock("@/lib/calendar-day", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/calendar-day")>()),
  deviceTimeZone: () => "UTC",
}));

vi.mock("@/lib/server-goal-context", () => ({
  loadServerDailyGoalContext: async (_supabase: unknown, input: { date: string; targets: unknown }) => {
    state.goalDates.push(input.date);
    return { targets: input.targets };
  },
}));

vi.mock("@/lib/day-log-repository", () => ({
  loadDayMeals: async (_supabase: unknown, _userId: string, date: string, timeZone: string) => {
    state.mealDays.push({ date, timeZone });
    return [];
  },
}));

function query(table: string) {
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      if (table === "daily_logs" && column === "log_date") state.logDates.push(value);
      return builder;
    },
    single: async () => ({ data: null, error: null }),
    maybeSingle: async () => ({ data: null, error: null }),
  };
  return builder;
}

vi.mock("@/lib/app-identity", () => ({
  resolveAppIdentity: async () => ({
    mode: "authenticated",
    user: { id: "user-1" },
    supabase: { from: query },
  }),
}));

import ScoreDetailPage from "@/app/app/dashboard/score/page";
import DashboardPage from "@/app/app/dashboard/page";
import NutritionPage from "@/app/app/nutrition/page";
import DailyReviewPage from "@/app/app/daily-review/page";
import ProgressPage from "@/app/app/progress/page";
import { serverCalendarDay } from "@/lib/server-calendar-day";

const cases = [
  { zone: "Asia/Tokyo", instant: "2026-12-03T14:59:00Z", local: "2026-12-03", when: "just before midnight" },
  { zone: "Asia/Tokyo", instant: "2026-12-03T15:01:00Z", local: "2026-12-04", when: "just after midnight" },
  { zone: "America/Los_Angeles", instant: "2026-12-04T07:59:00Z", local: "2026-12-03", when: "just before midnight" },
  { zone: "America/Los_Angeles", instant: "2026-12-04T08:01:00Z", local: "2026-12-04", when: "just after midnight" },
];

describe("score page calendar day", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    state.logDates = [];
    state.goalDates = [];
    state.mealDays = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    state.zoneCookie = undefined;
  });

  it.each(cases)("$zone $when reads the same local day as the dashboard", async ({ zone, instant, local }) => {
    vi.setSystemTime(new Date(instant));
    state.zoneCookie = zone;

    await ScoreDetailPage();
    const dashboard = await serverCalendarDay();

    expect(dashboard.date).toBe(local);
    expect(state.logDates).toEqual([local]);
    expect(state.goalDates).toEqual([local]);
  });

  const mealPages = [
    { name: "Today", Page: DashboardPage, readsLog: true },
    { name: "nutrition", Page: NutritionPage, readsLog: false },
    { name: "daily review", Page: DailyReviewPage, readsLog: false },
    { name: "progress", Page: ProgressPage, readsLog: false },
  ];

  for (const { name, Page, readsLog } of mealPages) {
    it.each(cases)(`${name}: $zone $when reads meals, log and goals for the cookie's local day`, async ({ zone, instant, local }) => {
      vi.setSystemTime(new Date(instant));
      state.zoneCookie = zone;

      await Page();

      expect(state.mealDays).toEqual([{ date: local, timeZone: zone }]);
      expect(state.logDates).toEqual(readsLog ? [local] : []);
      expect(state.goalDates).toEqual([local]);
    });
  }
});
