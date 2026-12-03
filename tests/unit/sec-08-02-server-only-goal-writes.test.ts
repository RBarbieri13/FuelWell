import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fakeSupabase, goalPlan, goalState, onboardedProfile, planRow, putRequest, type Stored,
} from "./sec-08-02-goal-gate-fixture";

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), createServiceClient: vi.fn() }));

vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.createServiceClient }));

import { PUT } from "@/app/api/user-state/goal-context/route";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const small = { calories: 2150, protein: 165, carbs: 215, fat: 68 };
const large = { calories: 1700, protein: 150, carbs: 170, fat: 55 };
const summary = { provider: "garmin", status: "connected", date: "2026-12-03", sourceLabel: "Garmin Connect" };

function signIn(stored: Stored, options?: Parameters<typeof fakeSupabase>[2]) {
  const session = fakeSupabase(USER, stored, options);
  mocks.createClient.mockResolvedValue(session.client);
  mocks.createServiceClient.mockReturnValue(session.storage.client);
  return session;
}

async function put(body: Record<string, unknown>) {
  const response = await PUT(putRequest({ expectedUserId: USER, ...body }));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("goal targets are written with the service key only (SEC-08.02, SEC-08.06)", () => {
  const account = (): Stored => ({ profile: onboardedProfile(), plan: planRow(goalPlan(2200)) });

  it("reads and writes nothing through the member's session, for a small and for a confirmed change", async () => {
    const stored = account();
    const session = signIn(stored);

    expect((await put({ profileTargets: small })).status).toBe(200);
    const askedTargets = await put({ profileTargets: large });
    expect((await put({ profileTargets: large, confirmationToken: askedTargets.body.confirmationToken })).status).toBe(200);
    expect((await put({ goalPlan: goalPlan(2250, 165, 225, 72, 1850, 2600) })).status).toBe(200);
    const askedPlan = await put({ goalPlan: goalPlan(1700) });
    expect((await put({ goalPlan: goalPlan(1700), confirmationToken: askedPlan.body.confirmationToken })).status).toBe(200);

    expect(session.from).not.toHaveBeenCalled();
    expect(session.rpc).not.toHaveBeenCalled();
    expect(session.writes).toEqual([]);
    expect(session.storage.writes.map((call) => call.rpc)).toEqual([
      "save_profile_targets_with_history", "save_profile_targets_with_history", "save_goal_with_history", "save_goal_with_history",
    ]);
    expect(stored.events?.map((event) => event.approval)).toEqual([null, "user-confirmed", null, "user-confirmed"]);
  });

  it("names the session's user as the owner of every call, whatever the request names", async () => {
    const session = signIn(account());
    await put({ profileTargets: small, userId: OTHER, p_owner: OTHER });
    await put({ goalPlan: goalPlan(2250, 165, 225, 72, 1850, 2600), userId: OTHER });

    expect(session.storage.rpc.mock.calls.map(([, args]) => args.p_owner)).toEqual([USER, USER, USER, USER]);
  });

  it("passes the state it decided on, so the database can refuse a write made on stale values", async () => {
    const stored = account();
    const session = signIn(stored);
    const decidedOn = goalState(stored);
    await put({ profileTargets: small });

    expect(session.storage.writes[0].args).toMatchObject({ p_before: decidedOn, p_confirmed: false, p_complete_onboarding: false });
  });

  it("answers 503 and reads and writes nothing when the service client cannot be built", async () => {
    const stored = account();
    signIn(stored);
    const token = (await put({ goalPlan: goalPlan(1700) })).body.confirmationToken;
    vi.clearAllMocks();
    const session = signIn(stored);
    mocks.createServiceClient.mockImplementation(() => { throw new Error("Server storage is unavailable."); });

    for (const body of [
      { goalPlan: goalPlan(2250, 165, 225, 72, 1850, 2600) }, { goalPlan: goalPlan(1700), confirmationToken: token },
      { profileTargets: small }, { profileTargets: large }, { profileTargets: small, completeOnboarding: true },
    ]) {
      const result = await put(body);
      expect(result.status).toBe(503);
      expect(result.body).toEqual({ error: "Goal storage is unavailable right now, so this change was not saved." });
    }
    expect(session.from).not.toHaveBeenCalled();
    expect(session.rpc).not.toHaveBeenCalled();
    expect(session.storage.rpc).not.toHaveBeenCalled();
    expect(stored).toEqual(account());
  });

  it("still saves an integration summary with the member's session, without the service key", async () => {
    const session = signIn(account());
    mocks.createServiceClient.mockImplementation(() => { throw new Error("Server storage is unavailable."); });
    const result = await put({ integrationSummary: summary });

    expect(result.status).toBe(200);
    expect(session.rpc).toHaveBeenCalledWith("save_integration_with_summary", expect.objectContaining({ p_owner: USER }));
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it("says so plainly, and saves nothing, when the stored targets changed between its read and its write", async () => {
    const stored = account();
    const session = signIn(stored);
    const read = session.storage.rpc.getMockImplementation()!;
    session.storage.rpc.mockImplementation(async (name, args) => {
      const result = await read(name, args);
      // Another request of the same account lands between this request's read and its write.
      if (name === "goal_target_state") stored.profile = onboardedProfile(2300);
      return result;
    });

    for (const body of [{ profileTargets: small }, { goalPlan: goalPlan(2250, 165, 225, 72, 1850, 2600) }]) {
      stored.profile = onboardedProfile();
      const result = await put(body);
      expect(result.status).toBe(409);
      expect(result.body.confirmationRequired).toBeUndefined();
      expect(String(result.body.error)).toContain("changed while this was being saved");
    }
    expect(stored.events ?? []).toEqual([]);
    expect(stored.plan).toEqual(planRow(goalPlan(2200)));
  });
});
