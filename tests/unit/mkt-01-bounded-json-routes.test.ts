import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  repo: vi.fn(),
}));

vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: mocks.getUser }, from: mocks.from, rpc: mocks.rpc }),
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/app/api/account/objects", () => ({ removeCoachObjects: mocks.repo }));
vi.mock("@/lib/body-log-repository", () => ({ loadBodyLog: mocks.repo, saveBodyLogEntry: mocks.repo }));
vi.mock("@/lib/meal-plan-repository", () => ({ loadWeeklyMealPlan: mocks.repo, replaceWeeklyMealPlan: mocks.repo }));
vi.mock("@/lib/grocery-repository", () => ({ loadGroceryList: mocks.repo, replaceGroceryList: mocks.repo }));
vi.mock("@/lib/workout-log-repository", () => ({
  loadWorkoutLog: mocks.repo, saveWorkoutEntry: mocks.repo, deleteWorkoutEntry: mocks.repo,
}));
vi.mock("@/lib/day-log-repository", () => ({
  loadDayMeals: mocks.repo, saveMeal: mocks.repo, deleteDayMeal: mocks.repo, updateDayMealItem: mocks.repo,
}));
vi.mock("@/lib/authenticated-storage-repository", () => ({
  loadProfilePreferenceDocument: mocks.repo, mergeOwnProfilePreferences: mocks.repo,
  loadUserAppState: mocks.repo, saveUserAppState: mocks.repo, deleteUserAppState: mocks.repo,
}));

import { POST as bodyLogPost } from "@/app/api/body-log/route";
import { PUT as groceryListPut } from "@/app/api/grocery-list/route";
import { POST as workoutPost, DELETE as workoutDelete } from "@/app/api/workout-log/route";
import { PUT as mealPlanPut } from "@/app/api/meal-plan/route";
import { PUT as preferencesPut } from "@/app/api/user-state/preferences/route";
import { PUT as onboardingPut, DELETE as onboardingDelete } from "@/app/api/user-state/onboarding-draft/route";
import { PUT as historyPut } from "@/app/api/user-state/grocery-history/route";
import { POST as accountDeleteChallenge, DELETE as accountDelete } from "@/app/api/account/delete/route";
import { POST as dayLogPost, PATCH as dayLogPatch, DELETE as dayLogDelete } from "@/app/api/day-log/route";

const uuid = "6f1d2a4e-5b7c-4d8e-9f01-23456789abcd";
const date = "2026-06-15";
const oversize = "x".repeat(5 * 1024 * 1024);
const post = (method: string, body: string) =>
  new Request("https://fuelwell.test/api/x", { method, headers: { "content-type": "application/json" }, body });

const KiB = 1024;
const loggedAt = "2026-06-15T10:00:00.000Z";
// `limit` is the route's own byte limit, as passed to readBoundedJson.
const routes: Array<{ name: string; limit: number; call: (body: string) => Promise<Response>; valid: unknown }> = [
  { name: "body-log POST", limit: 8 * KiB, call: (b) => bodyLogPost(post("POST", b)),
    valid: { idempotencyKey: uuid, entry: { date, mood: 3 } } },
  { name: "grocery-list PUT", limit: 1024 * KiB, call: (b) => groceryListPut(post("PUT", b)), valid: { date, items: [] } },
  { name: "workout-log POST", limit: 128 * KiB, call: (b) => workoutPost(post("POST", b)),
    valid: { date, workout: { id: "w1", name: "Run", category: "cardio", durationMin: 30, loggedAt } } },
  { name: "workout-log DELETE", limit: 8 * KiB, call: (b) => workoutDelete(post("DELETE", b)), valid: { date, workoutId: "w1" } },
  { name: "meal-plan PUT", limit: 128 * KiB, call: (b) => mealPlanPut(post("PUT", b)), valid: { weekStart: date, days: [] } },
  { name: "preferences PUT", limit: 512 * KiB, call: (b) => preferencesPut(post("PUT", b)),
    valid: { expectedUserId: "u1", units: "metric" } },
  { name: "onboarding-draft PUT", limit: 256 * KiB, call: (b) => onboardingPut(post("PUT", b)),
    valid: { expectedUserId: "u1", draft: { step: 1, data: {} } } },
  { name: "onboarding-draft DELETE", limit: 4 * KiB, call: (b) => onboardingDelete(post("DELETE", b)), valid: { expectedUserId: "u1" } },
  { name: "grocery-history PUT", limit: 4096 * KiB, call: (b) => historyPut(post("PUT", b)), valid: { expectedUserId: "u1", history: [] } },
  { name: "day-log POST", limit: 128 * KiB, call: (b) => dayLogPost(post("POST", b)),
    valid: { date, meal: { id: uuid, mealType: "lunch", name: "Lunch", loggedAt, items: [] } } },
  { name: "day-log PATCH", limit: 128 * KiB, call: (b) => dayLogPatch(post("PATCH", b)),
    valid: { date, mealId: uuid, itemId: uuid, patch: { servings: 2 } } },
  { name: "day-log DELETE", limit: 128 * KiB, call: (b) => dayLogDelete(post("DELETE", b)), valid: { date, mealId: uuid } },
];
// Trailing whitespace keeps the JSON valid, so the two limit rows differ by one byte and nothing else.
const padded = (valid: unknown, bytes: number) => JSON.stringify(valid).padEnd(bytes, " ");
const dataAccessCalls = () => mocks.from.mock.calls.length + mocks.rpc.mock.calls.length + mocks.repo.mock.calls.length;

function expectNoDataAccess() {
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect(mocks.repo).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
});

describe.each(routes)("$name", ({ call, valid, limit }) => {
  it("answers malformed JSON with a controlled 400 and no database call", async () => {
    const response = await call("{not json");
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toHaveProperty("error");
    expectNoDataAccess();
  });

  it("refuses an oversized body with a controlled 4xx and no database call", async () => {
    const response = await call(JSON.stringify({ ...(valid as object), padding: oversize }));
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expectNoDataAccess();
  });

  it("reads a valid body of exactly its own limit and acts on it", async () => {
    const response = await call(padded(valid, limit));
    expect(response.status).not.toBe(400);
    expect(dataAccessCalls()).toBeGreaterThan(0);
  });

  it("refuses the same body one byte over its own limit with a 400 and no database call", async () => {
    const response = await call(padded(valid, limit + 1));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toHaveProperty("error");
    expectNoDataAccess();
  });
});

// The generic rows cannot bite here: zod drops unknown keys and a request with
// no challenge cookie stops at 400 either way. These rows hold a real challenge
// and the exact phrase, so only the bounded read stands between the body and
// the deletion.
describe("account/delete DELETE", () => {
  async function confirmedRequest(body: (phrase: string) => string) {
    const challenge = await accountDeleteChallenge();
    const { confirmationPhrase } = await challenge.json() as { confirmationPhrase: string };
    const cookie = challenge.headers.get("set-cookie")!.split(";")[0];
    return new Request("https://fuelwell.test/api/account/delete", {
      method: "DELETE",
      headers: { "content-type": "application/json", cookie },
      body: body(confirmationPhrase),
    });
  }

  it("deletes when the challenge and the exact phrase arrive in a normal-sized body", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ insert });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    const response = await accountDelete(await confirmedRequest((phrase) => JSON.stringify({ confirmation: phrase })));
    expect(response.status).toBe(200);
    expect(mocks.from).toHaveBeenCalledWith("account_delete_confirmation_uses");
    expect(mocks.rpc).toHaveBeenCalledWith("finish_confirmed_account_deletion", expect.anything());
  });

  it("reads a confirmation of exactly 4 KiB and refuses the same body one byte over", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ insert });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    const atLimit = await accountDelete(await confirmedRequest((phrase) => padded({ confirmation: phrase }, 4 * KiB)));
    expect(atLimit.status).toBe(200);

    vi.resetAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    const over = await accountDelete(await confirmedRequest((phrase) => padded({ confirmation: phrase }, 4 * KiB + 1)));
    expect(over.status).toBe(400);
    expectNoDataAccess();
  });

  it("never reads a body over 4 KiB as a confirmation, even with the challenge and the exact phrase", async () => {
    const request = await confirmedRequest((phrase) =>
      JSON.stringify({ confirmation: phrase, padding: "x".repeat(4 * 1024) }));
    const response = await accountDelete(request);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Invalid account deletion confirmation." });
    expectNoDataAccess();
  });

  it("answers malformed JSON with a controlled 400 through the bounded reader and no database call", async () => {
    const request = await confirmedRequest(() => "{not json");
    const unboundedRead = vi.spyOn(request, "json");
    const response = await accountDelete(request);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Invalid account deletion confirmation." });
    expect(unboundedRead).not.toHaveBeenCalled();
    expectNoDataAccess();
  });
});
