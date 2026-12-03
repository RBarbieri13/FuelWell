import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDefaultGoalPlan } from "@/lib/goal-context";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
  loadUserAppState: vi.fn(),
  saveUserAppState: vi.fn(),
  deleteUserAppState: vi.fn(),
  loadProfilePreferenceDocument: vi.fn(),
  mergeOwnProfilePreferences: vi.fn(),
  persistGoalPlan: vi.fn(),
  persistIntegrationSummary: vi.fn(),
}));

vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.createServiceClient }));
vi.mock("@/lib/authenticated-storage-repository", () => ({
  loadUserAppState: mocks.loadUserAppState,
  saveUserAppState: mocks.saveUserAppState,
  deleteUserAppState: mocks.deleteUserAppState,
  loadProfilePreferenceDocument: mocks.loadProfilePreferenceDocument,
  mergeOwnProfilePreferences: mocks.mergeOwnProfilePreferences,
}));
vi.mock("@/lib/coach/persistence", () => ({
  persistGoalPlan: mocks.persistGoalPlan,
  persistIntegrationSummary: mocks.persistIntegrationSummary,
}));

import {
  DELETE as deleteOnboarding,
  GET as getOnboarding,
  PUT as putOnboarding,
} from "@/app/api/user-state/onboarding-draft/route";
import {
  GET as getGroceryHistory,
  PUT as putGroceryHistory,
} from "@/app/api/user-state/grocery-history/route";
import {
  GET as getPreferences,
  PUT as putPreferences,
} from "@/app/api/user-state/preferences/route";
import { PUT as putGoalContext } from "@/app/api/user-state/goal-context/route";

function supabaseFor(userId: string | null) {
  const noRow = { select: () => noRow, eq: () => noRow, maybeSingle: async () => ({ data: null, error: null }) };
  return {
    auth: { getUser: vi.fn(async () => ({ data: { user: userId ? { id: userId } : null } })) },
    from: () => noRow,
  };
}

// The goal route reads the stored goal state with the service key before a goal write; this is a new account's.
const NEW_ACCOUNT = {
  profile: { calories: 2000, protein: 150, carbs: 250, fat: 65 }, onboardingComplete: false, plan: null, firstTargetWrite: true,
};
function goalStorage() {
  return { rpc: vi.fn(async () => ({ data: NEW_ACCOUNT, error: null })) };
}

function jsonRequest(body: unknown, method = "PUT") {
  return new Request("https://fuelwell.test/api/user-state", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createClient.mockResolvedValue(supabaseFor("session-user"));
  mocks.createServiceClient.mockReturnValue(goalStorage());
  mocks.saveUserAppState.mockImplementation(
    async (_client, _userId, _key, state) => state,
  );
  mocks.loadUserAppState.mockResolvedValue(null);
  mocks.loadProfilePreferenceDocument.mockResolvedValue({});
  mocks.mergeOwnProfilePreferences.mockImplementation(async (_client, patch) => patch);
});

describe("authenticated user-state routes", () => {
  it("derives onboarding ownership from the session instead of request data", async () => {
    const draft = { step: 4, data: { displayName: "Robby" } };
    const response = await putOnboarding(jsonRequest({
      draft,
      userId: "attacker-chosen-user",
      expectedUserId: "session-user",
    }));

    expect(response.status).toBe(200);
    await expect(response.clone().json()).resolves.toMatchObject({ userId: "session-user" });
    expect(mocks.saveUserAppState).toHaveBeenCalledWith(
      expect.anything(),
      "session-user",
      "onboarding_draft",
      draft,
    );
  });

  it("derives grocery-history ownership from the session", async () => {
    const history = [{
      id: "history-1",
      savedAt: "2026-08-09T12:00:00.000Z",
      itemCount: 1,
      checkedCount: 0,
      items: [{ id: "banana", name: "Bananas" }],
    }];
    const response = await putGroceryHistory(jsonRequest({
      history,
      userId: "other-user",
      expectedUserId: "session-user",
    }));

    expect(response.status).toBe(200);
    await expect(response.clone().json()).resolves.toMatchObject({ userId: "session-user" });
    expect(mocks.saveUserAppState).toHaveBeenCalledWith(
      expect.anything(),
      "session-user",
      "grocery_history",
      history,
    );
  });

  it("rejects onboarding and grocery writes after an in-flight account change", async () => {
    const onboarding = await putOnboarding(jsonRequest({
      expectedUserId: "user-a",
      draft: { step: 1, data: {} },
    }));
    const grocery = await putGroceryHistory(jsonRequest({
      expectedUserId: "user-a",
      history: [],
    }));

    expect(onboarding.status).toBe(409);
    expect(grocery.status).toBe(409);
    expect(mocks.saveUserAppState).not.toHaveBeenCalled();
  });

  it("uses the atomic preferences RPC repository and returns the acknowledged document", async () => {
    const preferences = {
      likes: ["salmon"], dislikes: [], diets: ["high-protein"], allergies: [],
    };
    mocks.mergeOwnProfilePreferences.mockResolvedValue({ ...preferences, units: "imperial" });
    const response = await putPreferences(jsonRequest({
      preferences,
      units: "imperial",
      expectedUserId: "session-user",
    }));

    expect(response.status).toBe(200);
    expect(mocks.mergeOwnProfilePreferences).toHaveBeenCalledWith(
      expect.anything(),
      { ...preferences, units: "imperial" },
    );
    await expect(response.json()).resolves.toEqual({
      preferences,
      units: "imperial",
      userId: "session-user",
    });
  });

  it("rejects a preference write if the browser's expected identity no longer matches the session", async () => {
    const response = await putPreferences(jsonRequest({
      expectedUserId: "user-a",
      units: "imperial",
    }));

    expect(response.status).toBe(409);
    expect(mocks.mergeOwnProfilePreferences).not.toHaveBeenCalled();
  });

  it("persists a goal under the authenticated user before acknowledging it", async () => {
    const goalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: "5d2c8e1a-3f4b-4c6d-8e9f-0a1b2c3d4e5f" };
    const response = await putGoalContext(jsonRequest({
      goalPlan,
      userId: "other-user",
      expectedUserId: "session-user",
    }));

    expect(response.status).toBe(200);
    await expect(response.clone().json()).resolves.toMatchObject({ userId: "session-user" });
    expect(mocks.persistGoalPlan).toHaveBeenCalledWith(
      expect.anything(),
      "session-user",
      goalPlan,
      "User goal context update", { before: NEW_ACCOUNT, confirmed: false, key: undefined },
    );
  });

  it("rejects a goal write if the authenticated account changed in flight", async () => {
    const goalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: "goal-1" };
    const response = await putGoalContext(jsonRequest({
      expectedUserId: "user-a",
      goalPlan,
    }));

    expect(response.status).toBe(409);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  // The member's database role can no longer write goal targets (migration 20261203130000),
  // so the write goes out with the service key, under the user the session names.
  it("writes a goal with the service key under the session's own user id", async () => {
    const client = supabaseFor("session-user");
    const storage = goalStorage();
    mocks.createClient.mockResolvedValue(client);
    mocks.createServiceClient.mockReturnValue(storage);
    const goalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: "5d2c8e1a-3f4b-4c6d-8e9f-0a1b2c3d4e5f" };
    const response = await putGoalContext(jsonRequest({ goalPlan, expectedUserId: "session-user" }));

    expect(response.status).toBe(200);
    expect(client.auth.getUser).toHaveBeenCalledTimes(1);
    expect(storage.rpc).toHaveBeenCalledWith("goal_target_state", { p_owner: "session-user" });
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
    expect(mocks.persistGoalPlan.mock.calls[0][0]).toBe(storage);
    expect(mocks.persistGoalPlan.mock.calls[0][1]).toBe("session-user");
  });

  it("rejects a signed-out goal write with 401 before any read or write", async () => {
    const client = { ...supabaseFor(null), from: vi.fn() };
    mocks.createClient.mockResolvedValue(client);
    const goalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: "goal-1" };
    const response = await putGoalContext(jsonRequest({ goalPlan, expectedUserId: "session-user" }));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Sign in to save goal context." });
    expect(client.from).not.toHaveBeenCalled();
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(mocks.persistIntegrationSummary).not.toHaveBeenCalled();
  });

  it("answers a goal write with the shared 503 when identity is unavailable, before any read or write", async () => {
    const goalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: "goal-1" };
    const outage = { name: "AuthRetryableFetchError", status: 503 };
    const lookups = [
      vi.fn(async () => ({ data: { user: null }, error: outage })),
      vi.fn(async () => { throw new TypeError("fetch failed"); }),
    ];
    for (const getUser of lookups) {
      const client = { auth: { getUser }, from: vi.fn() };
      mocks.createClient.mockResolvedValue(client);
      for (const body of [{ goalPlan }, { integrationSummary: { provider: "garmin", status: "connected", date: "2026-12-03", sourceLabel: "Garmin Connect" } }]) {
        const response = await putGoalContext(jsonRequest({ ...body, expectedUserId: "session-user" }));

        expect(response.status).toBe(503);
        expect(response.headers.get("cache-control")).toBe("no-store");
        await expect(response.json()).resolves.toEqual({
          error: "Account identity is unavailable right now. Try again shortly.",
        });
      }
      expect(client.from).not.toHaveBeenCalled();
    }
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(mocks.persistIntegrationSummary).not.toHaveBeenCalled();
  });

  it("rejects every signed-out write before a repository mutation", async () => {
    mocks.createClient.mockResolvedValue(supabaseFor(null));
    const response = await putOnboarding(jsonRequest({ draft: { step: 1, data: {} } }));

    expect(response.status).toBe(401);
    expect(mocks.saveUserAppState).not.toHaveBeenCalled();
  });

  it("returns the authenticated owner on every user-state read", async () => {
    const responses = await Promise.all([
      getOnboarding(),
      getGroceryHistory(),
      getPreferences(),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    await expect(Promise.all(responses.map((response) => response.json())))
      .resolves.toEqual(expect.arrayContaining([
        expect.objectContaining({ userId: "session-user" }),
        expect.objectContaining({ userId: "session-user" }),
        expect.objectContaining({ userId: "session-user" }),
      ]));
  });

  it("rejects every write or delete that omits expectedUserId", async () => {
    const goalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: "goal-1" };
    const responses = await Promise.all([
      putOnboarding(jsonRequest({ draft: { step: 1, data: {} } })),
      putGroceryHistory(jsonRequest({ history: [] })),
      putPreferences(jsonRequest({ units: "imperial" })),
      putGoalContext(jsonRequest({ goalPlan })),
      deleteOnboarding(jsonRequest({}, "DELETE")),
    ]);

    expect(responses.map((response) => response.status)).toEqual([400, 400, 400, 400, 400]);
    expect(mocks.saveUserAppState).not.toHaveBeenCalled();
    expect(mocks.mergeOwnProfilePreferences).not.toHaveBeenCalled();
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(mocks.deleteUserAppState).not.toHaveBeenCalled();
  });

  it("rejects delete when the expected account no longer matches the session", async () => {
    const response = await deleteOnboarding(jsonRequest(
      { expectedUserId: "user-a" },
      "DELETE",
    ));

    expect(response.status).toBe(409);
    expect(mocks.deleteUserAppState).not.toHaveBeenCalled();
  });

  it("returns the owner after an acknowledged delete", async () => {
    const response = await deleteOnboarding(jsonRequest(
      { expectedUserId: "session-user" },
      "DELETE",
    ));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ cleared: true, userId: "session-user" });
  });
});
