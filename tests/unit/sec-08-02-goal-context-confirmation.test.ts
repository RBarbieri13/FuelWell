import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fakeSupabase, goalPlan, goalState, newProfile, onboardedProfile, planInput, planRow, putRequest, type Stored,
} from "./sec-08-02-goal-gate-fixture";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
  persistGoalPlan: vi.fn(),
  persistIntegrationSummary: vi.fn(),
}));

vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.createServiceClient }));
vi.mock("@/lib/coach/persistence", () => ({
  persistGoalPlan: mocks.persistGoalPlan,
  persistIntegrationSummary: mocks.persistIntegrationSummary,
}));

import * as goalContextRoute from "@/app/api/user-state/goal-context/route";
import { PUT } from "@/app/api/user-state/goal-context/route";
import { verifyGoalChangeConfirmation } from "@/lib/goal-change-confirmation";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

function signIn(userId: string, stored: Stored, options?: Parameters<typeof fakeSupabase>[2]) {
  const session = fakeSupabase(userId, stored, options);
  mocks.createClient.mockResolvedValue(session.client);
  mocks.createServiceClient.mockReturnValue(session.storage.client);
  return session;
}

async function put(userId: string, body: Record<string, unknown>) {
  const response = await PUT(putRequest({ expectedUserId: userId, ...body }));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

// 2200 kcal stored, 1700 kcal proposed: more than the smaller of 10 percent and 250 kcal.
const storedPlan = () => ({ profile: onboardedProfile(), plan: planRow(goalPlan(2200)) });
const drastic = goalPlan(1700);

async function tokenFor(userId: string, stored: Stored, plan = drastic) {
  signIn(userId, stored);
  const first = await put(userId, { goalPlan: plan });
  expect(first.status).toBe(409);
  return first.body.confirmationToken as string;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.persistGoalPlan.mockImplementation(async (_client, _userId, plan) => plan);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("PUT /api/user-state/goal-context asks for confirmation before a high-impact goal change", () => {
  it("answers 409 with a token, an expiry and a summary, and writes nothing", async () => {
    const session = signIn(USER_A, storedPlan());
    const before = Date.now();
    const result = await put(USER_A, { goalPlan: drastic });

    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({ confirmationRequired: true });
    expect(typeof result.body.confirmationToken).toBe("string");
    expect(String(result.body.summary)).toContain("Daily calories: 2,200 kcal to 1,700 kcal");
    expect(typeof result.body.error).toBe("string");
    const expiresAt = Date.parse(String(result.body.expiresAt));
    expect(expiresAt - before).toBeGreaterThan(9 * 60_000);
    expect(expiresAt - before).toBeLessThanOrEqual(10 * 60_000 + 1000);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(session.writes).toEqual([]);
    expect(session.storage.writes).toEqual([]);
  });

  it("refuses a token minted for another user", async () => {
    const token = await tokenFor(USER_A, storedPlan());
    const session = signIn(USER_B, storedPlan());
    const result = await put(USER_B, { goalPlan: drastic, confirmationToken: token });

    expect(result.status).toBe(409);
    expect(result.body.confirmationRequired).toBe(true);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(session.writes).toEqual([]);
  });

  it("refuses a token when the proposal differs by one gram", async () => {
    const stored = storedPlan();
    const token = await tokenFor(USER_A, stored);
    const result = await put(USER_A, { goalPlan: goalPlan(1700, 161), confirmationToken: token });

    expect(result.status).toBe(409);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("refuses a token after the stored plan changed", async () => {
    const stored = storedPlan();
    const token = await tokenFor(USER_A, stored);
    stored.plan = planRow(goalPlan(2300));
    const result = await put(USER_A, { goalPlan: drastic, confirmationToken: token });

    expect(result.status).toBe(409);
    expect(String(result.body.summary)).toContain("Daily calories: 2,300 kcal to 1,700 kcal");
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("refuses an expired token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T12:00:00.000Z"));
    const token = await tokenFor(USER_A, storedPlan());
    vi.setSystemTime(new Date("2026-12-03T12:10:00.001Z"));
    const result = await put(USER_A, { goalPlan: drastic, confirmationToken: token });

    expect(result.status).toBe(409);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("refuses a token with a tampered signature or a tampered payload", async () => {
    const token = await tokenFor(USER_A, storedPlan());
    const [payload, signature] = token.split(".");
    const flipped = signature.slice(0, -2) + (signature.endsWith("AA") ? "BB" : "AA");
    const forgedPayload = Buffer.from(JSON.stringify({
      ...JSON.parse(Buffer.from(payload, "base64url").toString("utf8")), exp: Date.now() + 86_400_000,
    })).toString("base64url");

    for (const forged of [`${payload}.${flipped}`, `${forgedPayload}.${signature}`, "not-a-token"]) {
      const result = await put(USER_A, { goalPlan: drastic, confirmationToken: forged });
      expect(result.status).toBe(409);
    }
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("refuses a token issued in an earlier login session", async () => {
    const token = await tokenFor(USER_A, storedPlan());
    signIn(USER_A, storedPlan(), { sessionId: "login-session-2" });
    const result = await put(USER_A, { goalPlan: drastic, confirmationToken: token });

    expect(result.status).toBe(409);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("fails closed with a server error when no signing secret is configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const key of ["COACH_CONFIRMATION_SECRET", "AI_GATEWAY_API_KEY", "ANTHROPIC_API_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
      vi.stubEnv(key, "");
    }
    const session = signIn(USER_A, storedPlan());
    const result = await put(USER_A, { goalPlan: drastic });

    expect(result.status).toBe(503);
    expect(result.body.confirmationToken).toBeUndefined();
    expect(typeof result.body.error).toBe("string");
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(session.writes).toEqual([]);
  });

  it("fails closed when the stored targets cannot be read", async () => {
    const session = signIn(USER_A, storedPlan(), { failReads: true });
    const result = await put(USER_A, { goalPlan: goalPlan(2250) });

    expect(result.status).toBe(500);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(session.writes).toEqual([]);
  });

  it("treats an onboarded profile with no goal plan row as the stored targets", async () => {
    signIn(USER_A, { profile: onboardedProfile(2200), plan: null });
    const result = await put(USER_A, { goalPlan: drastic });

    expect(result.status).toBe(409);
    expect(String(result.body.summary)).toContain("Daily calories: 2,200 kcal to 1,700 kcal");
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("writes a change that is not high-impact with no extra step", async () => {
    const stored = storedPlan();
    const session = signIn(USER_A, stored);
    const plan = goalPlan(2250, 165, 225, 72, 1850, 2600);
    const result = await put(USER_A, { goalPlan: plan });

    expect(result.status).toBe(200);
    expect(result.body.confirmationRequired).toBeUndefined();
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
    expect(mocks.persistGoalPlan).toHaveBeenCalledWith(session.storage.client, USER_A, plan, "User goal context update",
      { before: goalState(stored), confirmed: false, key: undefined });
  });

  it("writes the first plan of an account that has none without confirmation", async () => {
    signIn(USER_A, { profile: newProfile(), plan: null });
    const result = await put(USER_A, { goalPlan: goalPlan(3200, 200, 380, 100) });

    expect(result.status).toBe(200);
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
  });

  it("rejects a plan whose macros contradict its calories with 400 and no database call", async () => {
    const session = signIn(USER_A, { profile: null, plan: null });
    const result = await put(USER_A, { goalPlan: goalPlan(1200, 400, 800, 250, 1200, 7000) });

    expect(result.status).toBe(400);
    expect(String(result.body.error)).toContain("add up to the daily calorie target");
    expect(session.from).not.toHaveBeenCalled();
    expect(session.storage.rpc).not.toHaveBeenCalled();
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("answers a malformed body with 400 and an oversized body with 413, with no database call", async () => {
    const session = signIn(USER_A, storedPlan());
    const malformed = await PUT(putRequest('{"expectedUserId":"' + USER_A + '","goalPlan":{'));
    const oversized = await PUT(putRequest({
      expectedUserId: USER_A, goalPlan: { ...drastic, goalReason: "x".repeat(70 * 1024) },
    }));
    const chunked = await PUT(new Request("https://fuelwell.test/api/user-state/goal-context", {
      method: "PUT",
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"expectedUserId":"' + USER_A + '","pad":"' + "x".repeat(70 * 1024) + '"}'));
          controller.close();
        },
      }),
      // Node requires duplex for a streamed request body; the DOM type omits it.
      duplex: "half",
    } as RequestInit));

    expect(malformed.status).toBe(400);
    expect(oversized.status).toBe(413);
    expect(chunked.status).toBe(413);
    expect(session.from).not.toHaveBeenCalled();
    expect(session.storage.rpc).not.toHaveBeenCalled();
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });
});

describe("PUT /api/user-state/goal-context gates profile daily targets the same way", () => {
  const targets = { calories: 1700, protein: 150, carbs: 170, fat: 55 };

  it("answers 409 and writes nothing for a high-impact profile target change", async () => {
    const session = signIn(USER_A, { profile: onboardedProfile(), plan: null });
    const result = await put(USER_A, { profileTargets: targets });

    expect(result.status).toBe(409);
    expect(result.body.confirmationRequired).toBe(true);
    expect(session.writes).toEqual([]);
    expect(session.storage.writes).toEqual([]);
  });

  it("does not accept a goal plan token for a profile target change", async () => {
    const stored = { profile: onboardedProfile(), plan: null };
    const token = await tokenFor(USER_A, stored, goalPlan(1700, 150, 170, 55));
    const session = signIn(USER_A, stored);
    const result = await put(USER_A, { profileTargets: targets, confirmationToken: token });

    expect(result.status).toBe(409);
    expect(session.writes).toEqual([]);
    expect(session.storage.writes).toEqual([]);
  });

  it("writes first-run targets and small changes without confirmation", async () => {
    const account = { profile: newProfile(), plan: null };
    const firstRun = signIn(USER_A, account);
    expect((await put(USER_A, { profileTargets: targets })).status).toBe(200);
    expect(firstRun.storage.writes).toEqual([{
      rpc: "save_profile_targets_with_history",
      args: expect.objectContaining({ p_owner: USER_A, p_targets: targets, p_confirmed: false, p_complete_onboarding: false }),
    }]);
    expect(account.profile).toMatchObject({ calorie_target: 1700, protein_target: 150, carbs_target: 170, fat_target: 55 });
    expect(firstRun.writes).toEqual([]);

    const small = signIn(USER_A, { profile: onboardedProfile(), plan: null });
    const result = await put(USER_A, { profileTargets: { calories: 2150, protein: 165, carbs: 215, fat: 68 } });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ userId: USER_A, profileTargets: { calories: 2150 } });
    expect(small.storage.writes.map((call) => call.rpc)).toEqual(["save_profile_targets_with_history"]);
    expect(small.writes).toEqual([]);
  });

  it("rejects targets outside the limits or contradicting their calories with 400 and no database call", async () => {
    const session = signIn(USER_A, { profile: onboardedProfile(), plan: null });
    const responses = await Promise.all([
      put(USER_A, { profileTargets: { ...targets, calories: 900 } }),
      put(USER_A, { profileTargets: { calories: 1200, protein: 400, carbs: 800, fat: 250 } }),
      put(USER_A, { profileTargets: { calories: 2000, protein: 150, carbs: 250 } }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([400, 400, 400]);
    expect(String(responses[0].body.error)).toContain("calories");
    expect(String(responses[1].body.error)).toContain("add up to the daily calorie target");
    expect(String(responses[2].body.error)).toContain("fat");
    expect(session.from).not.toHaveBeenCalled();
    expect(session.storage.rpc).not.toHaveBeenCalled();
  });
});

describe("PUT /api/user-state/goal-context takes its identity from the shared lookup (DAT-09.01)", () => {
  const IDENTITY_UNAVAILABLE = { error: "Account identity is unavailable right now. Try again shortly." };
  const targets = { calories: 1700, protein: 150, carbs: 170, fat: 55 };
  const summary = { provider: "garmin", status: "connected", date: "2026-12-03", sourceLabel: "Garmin Connect" };

  function expectNothingTouched(session: ReturnType<typeof signIn>) {
    expect(session.from).not.toHaveBeenCalled();
    expect(session.client.auth.getClaims).not.toHaveBeenCalled();
    expect(session.writes).toEqual([]);
    expect(session.storage.rpc).not.toHaveBeenCalled();
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(mocks.persistIntegrationSummary).not.toHaveBeenCalled();
  }

  const outages: Array<[string, (session: ReturnType<typeof signIn>) => void]> = [
    ["the auth server cannot be reached", (session) => {
      session.client.auth.getUser.mockResolvedValue(
        { data: { user: null }, error: { name: "AuthRetryableFetchError", status: 503 } } as never,
      );
    }],
    ["the lookup throws", (session) => {
      session.client.auth.getUser.mockRejectedValue(new TypeError("fetch failed"));
    }],
    ["the session client cannot be built", () => {
      mocks.createClient.mockRejectedValue(new Error("cookies unavailable"));
    }],
  ];

  it("exposes PUT only, so there is no read to answer for a signed-out or unavailable identity", () => {
    expect(Object.keys(goalContextRoute)).toEqual(["PUT"]);
  });

  it("binds the token to the session's user and login session, whatever the request names", async () => {
    const stored = storedPlan();
    const session = signIn(USER_A, stored);
    const asked = await put(USER_A, { goalPlan: drastic, userId: USER_B });
    const bindings = {
      token: asked.body.confirmationToken as string, scope: "goal-plan" as const,
      current: goalState(stored)!, proposed: planInput(drastic),
    };

    expect(asked.status).toBe(409);
    expect(session.client.auth.getUser).toHaveBeenCalledTimes(1);
    expect(session.client.auth.getClaims).toHaveBeenCalledTimes(1);
    // A token that confirms the change answers with the key its write is stored under.
    expect(verifyGoalChangeConfirmation({ ...bindings, userId: USER_A, sessionId: "login-session-1" })).toEqual(expect.any(String));
    expect(verifyGoalChangeConfirmation({ ...bindings, userId: USER_B, sessionId: "login-session-1" })).toBeNull();
    expect(verifyGoalChangeConfirmation({ ...bindings, userId: USER_A, sessionId: "login-session-2" })).toBeNull();
    expect(verifyGoalChangeConfirmation({ ...bindings, userId: USER_A, sessionId: null })).toBeNull();

    const confirmed = await put(USER_A, { goalPlan: drastic, confirmationToken: bindings.token, userId: USER_B });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.userId).toBe(USER_A);
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
    // The write goes out with the service key; the member's session cannot write goal targets.
    expect(mocks.persistGoalPlan.mock.calls[0][0]).toBe(session.storage.client);
    expect(mocks.persistGoalPlan.mock.calls[0][0]).not.toBe(session.client);
    expect(mocks.persistGoalPlan.mock.calls[0][1]).toBe(USER_A);
    expect(mocks.persistGoalPlan.mock.calls[0][4]).toMatchObject({ before: goalState(stored), confirmed: true });
    expect(String(mocks.persistGoalPlan.mock.calls[0][3])).toContain("User-confirmed high-impact goal change");
  });

  it.each([
    ["no session", { data: { user: null } }],
    ["a session the auth server has ruled missing", { data: { user: null }, error: { name: "AuthSessionMissingError" } }],
    ["a token the auth server rejects", { data: { user: null }, error: { name: "AuthApiError", status: 403, code: "bad_jwt" } }],
  ])("keeps the 401 for %s and touches nothing", async (_name, lookup) => {
    const token = await tokenFor(USER_A, storedPlan());
    vi.clearAllMocks();
    const session = signIn(USER_A, storedPlan());
    session.client.auth.getUser.mockResolvedValue(lookup as never);

    for (const body of [
      { goalPlan: drastic }, { goalPlan: drastic, confirmationToken: token },
      { profileTargets: targets }, { integrationSummary: summary },
    ]) {
      const result = await put(USER_A, body);
      expect(result.status).toBe(401);
      expect(result.body).toEqual({ error: "Sign in to save goal context." });
    }
    expectNothingTouched(session);
  });

  it.each(outages)("answers the shared 503 when %s, with no token and no read or write", async (_name, breakLookup) => {
    const session = signIn(USER_A, storedPlan());
    breakLookup(session);

    for (const body of [{ goalPlan: drastic }, { profileTargets: targets }, { integrationSummary: summary }]) {
      const response = await PUT(putRequest({ expectedUserId: USER_A, ...body }));
      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("retry-after")).toBe("5");
      expect(await response.json()).toEqual(IDENTITY_UNAVAILABLE);
    }
    expectNothingTouched(session);
  });

  it.each(outages)("does not spend a valid token when %s", async (_name, breakLookup) => {
    const stored = storedPlan();
    const token = await tokenFor(USER_A, stored);
    vi.clearAllMocks();
    const session = signIn(USER_A, stored);
    breakLookup(session);

    const result = await put(USER_A, { goalPlan: drastic, confirmationToken: token });
    expect(result.status).toBe(503);
    expect(result.body).toEqual(IDENTITY_UNAVAILABLE);
    expectNothingTouched(session);

    // The same token still confirms the change once identity is back.
    signIn(USER_A, stored);
    mocks.persistGoalPlan.mockImplementation(async (_client, _userId, plan) => plan);
    expect((await put(USER_A, { goalPlan: drastic, confirmationToken: token })).status).toBe(200);
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
  });
});
