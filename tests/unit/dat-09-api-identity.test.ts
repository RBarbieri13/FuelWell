import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  createClient: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  loadBodyLog: vi.fn(),
  saveBodyLogEntry: vi.fn(),
  loadWeeklyMealPlan: vi.fn(),
  replaceWeeklyMealPlan: vi.fn(),
  loadProfilePreferenceDocument: vi.fn(),
  mergeOwnProfilePreferences: vi.fn(),
  loadUserAppState: vi.fn(),
  saveUserAppState: vi.fn(),
  deleteUserAppState: vi.fn(),
  loadDayMeals: vi.fn(),
  loadGroceryList: vi.fn(),
  replaceGroceryList: vi.fn(),
  loadWorkoutLog: vi.fn(),
  readLogRevision: vi.fn(),
}));

vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/body-log-repository", () => ({
  loadBodyLog: mocks.loadBodyLog, saveBodyLogEntry: mocks.saveBodyLogEntry,
}));
vi.mock("@/lib/meal-plan-repository", () => ({
  loadWeeklyMealPlan: mocks.loadWeeklyMealPlan, replaceWeeklyMealPlan: mocks.replaceWeeklyMealPlan,
}));
vi.mock("@/lib/authenticated-storage-repository", () => ({
  loadProfilePreferenceDocument: mocks.loadProfilePreferenceDocument,
  mergeOwnProfilePreferences: mocks.mergeOwnProfilePreferences,
  loadUserAppState: mocks.loadUserAppState,
  saveUserAppState: mocks.saveUserAppState,
  deleteUserAppState: mocks.deleteUserAppState,
}));
vi.mock("@/lib/day-log-repository", () => ({
  loadDayMeals: mocks.loadDayMeals, saveMeal: vi.fn(), deleteDayMeal: vi.fn(), updateDayMealItem: vi.fn(),
}));
vi.mock("@/lib/grocery-repository", () => ({
  loadGroceryList: mocks.loadGroceryList, replaceGroceryList: mocks.replaceGroceryList,
}));
vi.mock("@/lib/workout-log-repository", () => ({
  loadWorkoutLog: mocks.loadWorkoutLog, saveWorkoutEntry: vi.fn(), deleteWorkoutEntry: vi.fn(),
}));
vi.mock("@/lib/log-transaction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/log-transaction")>()),
  readLogRevision: mocks.readLogRevision,
}));

import { GET as bodyLogGet, POST as bodyLogPost } from "@/app/api/body-log/route";
import { GET as mealPlanGet, PUT as mealPlanPut } from "@/app/api/meal-plan/route";
import { GET as preferencesGet, PUT as preferencesPut } from "@/app/api/user-state/preferences/route";
import { GET as onboardingGet, PUT as onboardingPut, DELETE as onboardingDelete } from "@/app/api/user-state/onboarding-draft/route";
import { GET as groceryHistoryGet, PUT as groceryHistoryPut } from "@/app/api/user-state/grocery-history/route";
import { GET as dayLogGet, POST as dayLogPost, PATCH as dayLogPatch, DELETE as dayLogDelete } from "@/app/api/day-log/route";
import { GET as groceryListGet, PUT as groceryListPut } from "@/app/api/grocery-list/route";
import { GET as workoutLogGet, POST as workoutLogPost, DELETE as workoutLogDelete } from "@/app/api/workout-log/route";
import { GET as exportGet } from "@/app/api/account/export/route";
import { POST as deletePost, DELETE as deleteDelete } from "@/app/api/account/delete/route";

const URL_BASE = "https://fuelwell.test/api/x";
const uuid = "6f1d2a4e-5b7c-4d8e-9f01-23456789abcd";
const json = (body: unknown, method: string) => new Request(URL_BASE, {
  method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const get = (query = "") => new Request(`${URL_BASE}${query}`);

type Case = { name: string; call: () => Promise<Response>; signedOut: { status: number; body?: unknown } };
const cases: Case[] = [
  { name: "body-log GET", call: () => bodyLogGet(), signedOut: { status: 200, body: { signedIn: false, entries: [] } } },
  { name: "body-log POST", signedOut: { status: 401 },
    call: () => bodyLogPost(json({ idempotencyKey: uuid, entry: { date: "2026-06-15", mood: 3 } }, "POST")) },
  { name: "meal-plan GET", call: () => mealPlanGet(get("?weekStart=2026-06-15")), signedOut: { status: 200, body: { signedIn: false, days: [] } } },
  { name: "meal-plan PUT", signedOut: { status: 401 }, call: () => mealPlanPut(json({ weekStart: "2026-06-15", days: [] }, "PUT")) },
  { name: "preferences GET", call: () => preferencesGet(), signedOut: { status: 401 } },
  { name: "preferences PUT", signedOut: { status: 401 },
    call: () => preferencesPut(json({ expectedUserId: "u1", units: "metric" }, "PUT")) },
  { name: "onboarding-draft GET", call: () => onboardingGet(), signedOut: { status: 401 } },
  { name: "onboarding-draft PUT", signedOut: { status: 401 },
    call: () => onboardingPut(json({ expectedUserId: "u1", draft: { step: 1, data: {} } }, "PUT")) },
  { name: "onboarding-draft DELETE", signedOut: { status: 401 }, call: () => onboardingDelete(json({ expectedUserId: "u1" }, "DELETE")) },
  { name: "grocery-history GET", call: () => groceryHistoryGet(), signedOut: { status: 401 } },
  { name: "grocery-history PUT", signedOut: { status: 401 },
    call: () => groceryHistoryPut(json({ expectedUserId: "u1", history: [] }, "PUT")) },
  { name: "day-log GET", call: () => dayLogGet(get("?date=2026-06-15")), signedOut: { status: 200, body: { signedIn: false, meals: [] } } },
  { name: "day-log POST", signedOut: { status: 401 }, call: () => dayLogPost(json({}, "POST")) },
  { name: "day-log PATCH", signedOut: { status: 401 }, call: () => dayLogPatch(json({}, "PATCH")) },
  { name: "day-log DELETE", signedOut: { status: 401 }, call: () => dayLogDelete(json({}, "DELETE")) },
  { name: "grocery-list GET", call: () => groceryListGet(get("?date=2026-06-15")), signedOut: { status: 200, body: { signedIn: false, items: [] } } },
  { name: "grocery-list PUT", signedOut: { status: 401 }, call: () => groceryListPut(json({ date: "2026-06-15", items: [] }, "PUT")) },
  { name: "workout-log GET", call: () => workoutLogGet(get("?date=2026-06-15")), signedOut: { status: 200, body: { signedIn: false, workouts: [] } } },
  { name: "workout-log POST", signedOut: { status: 401 }, call: () => workoutLogPost(json({}, "POST")) },
  { name: "workout-log DELETE", signedOut: { status: 401 }, call: () => workoutLogDelete(json({}, "DELETE")) },
  { name: "account/export GET", call: () => exportGet(), signedOut: { status: 401 } },
  { name: "account/delete POST", call: () => deletePost(), signedOut: { status: 401 } },
  { name: "account/delete DELETE", signedOut: { status: 401 }, call: () => deleteDelete(json({ confirmation: "x" }, "DELETE")) },
];

function expectNoDataAccess() {
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
  for (const [name, fn] of Object.entries(mocks)) {
    if (["getUser", "createClient", "from", "rpc"].includes(name)) continue;
    expect(fn, name).not.toHaveBeenCalled();
  }
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.createClient.mockImplementation(async () => ({
    auth: { getUser: mocks.getUser }, from: mocks.from, rpc: mocks.rpc,
  }));
});

describe("readApiIdentity", () => {
  it("reports an authenticated user with the client that verified it", async () => {
    const { readApiIdentity } = await import("@/lib/api-identity");
    mocks.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    expect(await readApiIdentity()).toMatchObject({ status: "authenticated", user: { id: "u1" } });
  });

  it("reports signed-out for no user, a missing session, or a mock with no error key", async () => {
    const { readApiIdentity } = await import("@/lib/api-identity");
    mocks.getUser.mockResolvedValueOnce({ data: { user: null } });
    expect(await readApiIdentity()).toEqual({ status: "signed-out" });
    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    expect(await readApiIdentity()).toEqual({ status: "signed-out" });
  });

  it("reports unavailable for a lookup error, a thrown lookup, or a failed client", async () => {
    const { readApiIdentity } = await import("@/lib/api-identity");
    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error("auth service down") });
    expect(await readApiIdentity()).toEqual({ status: "unavailable" });
    mocks.getUser.mockRejectedValueOnce(new Error("network"));
    expect(await readApiIdentity()).toEqual({ status: "unavailable" });
    mocks.createClient.mockRejectedValueOnce(new Error("cookies"));
    expect(await readApiIdentity()).toEqual({ status: "unavailable" });
  });

  it("never treats a user that arrives with an error, or with no id, as verified", async () => {
    const { readApiIdentity } = await import("@/lib/api-identity");
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: "u1" } }, error: new Error("stale") });
    expect(await readApiIdentity()).toEqual({ status: "unavailable" });
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: "u1" } }, error: { name: "AuthSessionMissingError" } });
    expect(await readApiIdentity()).toEqual({ status: "unavailable" });
    for (const user of [{}, { id: "" }, { id: 7 }]) {
      mocks.getUser.mockResolvedValueOnce({ data: { user }, error: null });
      expect(await readApiIdentity()).toEqual({ status: "unavailable" });
    }
  });
});

describe("migrated API routes", () => {
  it.each(cases)("$name fails closed with 503 when the identity lookup errors", async ({ call }) => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("auth service down") });
    const response = await call();
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).not.toHaveProperty("signedIn");
    expect(body.error).toMatch(/unavailable/i);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expectNoDataAccess();
  });

  it.each(cases)("$name keeps its signed-out response when there is no session", async ({ call, signedOut }) => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    const response = await call();
    expect(response.status).toBe(signedOut.status);
    if (signedOut.body) await expect(response.json()).resolves.toEqual(signedOut.body);
    expectNoDataAccess();
  });

  it("serves the authenticated body-log, meal-plan and preferences reads unchanged", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-a" } } });
    mocks.loadBodyLog.mockResolvedValue([{ date: "2026-06-15", mood: 3 }]);
    mocks.loadWeeklyMealPlan.mockResolvedValue([]);
    mocks.loadProfilePreferenceDocument.mockResolvedValue({ units: "imperial", likes: ["rice"] });

    const body = await bodyLogGet();
    expect(body.status).toBe(200);
    await expect(body.json()).resolves.toEqual({
      signedIn: true, userId: "user-a", entries: [{ date: "2026-06-15", mood: 3 }],
    });
    const plan = await mealPlanGet(get("?weekStart=2026-06-15"));
    await expect(plan.json()).resolves.toEqual({
      signedIn: true, userId: "user-a", weekStart: "2026-06-15", days: [],
    });
    const prefs = await preferencesGet();
    await expect(prefs.json()).resolves.toEqual({
      preferences: { likes: ["rice"], dislikes: [], diets: [], allergies: [] },
      units: "imperial", userId: "user-a",
    });
    expect(mocks.loadBodyLog).toHaveBeenCalledWith(expect.anything(), "user-a");
  });
});
