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
const targets = (calories: number) => ({ calories, protein: 150, carbs: 170, fat: 55 });
const plan = (calories: number) => goalPlan(calories, 150, 170, 55, 1200, 1900);

function signIn(stored: Stored, options?: Parameters<typeof fakeSupabase>[2]) {
  const session = fakeSupabase(USER, stored, options);
  mocks.createClient.mockResolvedValue(session.client);
  mocks.createServiceClient.mockReturnValue(session.storage.client);
  return session;
}

async function put(body: Record<string, unknown>, headers?: Record<string, string>) {
  const response = await PUT(putRequest({ expectedUserId: USER, ...body }, headers));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// 1550 to 1450 kcal is high-impact (lowered below 1500); 1450 back to 1550 is not.
describe("one confirmation writes one approval (SEC-08.06)", () => {
  it("refuses a replayed profile confirmation after the targets were moved back", async () => {
    const stored: Stored = { profile: onboardedProfile(1550, 150, 170, 55), plan: null };
    signIn(stored);
    const asked = await put({ profileTargets: targets(1450) });
    expect(asked.status).toBe(409);
    const token = asked.body.confirmationToken;

    expect((await put({ profileTargets: targets(1450), confirmationToken: token })).status).toBe(200);
    expect((await put({ profileTargets: targets(1550) })).status).toBe(200);
    const replay = await put({ profileTargets: targets(1450), confirmationToken: token });

    expect(replay.status).toBe(409);
    expect(replay.body.confirmationRequired).toBe(true);
    expect(replay.body.confirmationToken).not.toBe(token);
    expect(stored.profile?.calorie_target).toBe(1550);
    expect(stored.events?.map((event) => event.approval)).toEqual(["user-confirmed", null]);
  });

  it("refuses a replayed goal plan confirmation after the plan was moved back", async () => {
    const stored: Stored = { profile: onboardedProfile(1550, 150, 170, 55), plan: planRow(plan(1550)) };
    signIn(stored);
    const asked = await put({ goalPlan: plan(1450) });
    expect(asked.status).toBe(409);
    const token = asked.body.confirmationToken;

    expect((await put({ goalPlan: plan(1450), confirmationToken: token })).status).toBe(200);
    expect((await put({ goalPlan: plan(1550) })).status).toBe(200);
    const replay = await put({ goalPlan: plan(1450), confirmationToken: token });

    expect(replay.status).toBe(409);
    expect(replay.body.confirmationRequired).toBe(true);
    expect(stored.plan?.macro_targets.calories).toBe(1550);
    expect(stored.events?.map((event) => event.approval)).toEqual(["user-confirmed", null]);
  });

  it("stores a confirmed write under a key taken from the token, not from the request", async () => {
    const stored: Stored = { profile: onboardedProfile(1550, 150, 170, 55), plan: planRow(plan(1550)) };
    const session = signIn(stored);
    const asked = await put({ goalPlan: plan(1450) });
    const header = { "idempotency-key": "5d3c1b7e-0a7c-4a53-9d5a-6a1a6e0c9f10" };
    await put({ goalPlan: plan(1450), confirmationToken: asked.body.confirmationToken }, header);
    await put({ goalPlan: plan(1550) }, header);

    const [confirmed, plain] = session.storage.writes.map((call) => call.args.p_key);
    expect(confirmed).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(confirmed).not.toBe(header["idempotency-key"]);
    expect(plain).toBe(header["idempotency-key"]);
  });
});

describe("the approval row is written with the change, from the stored state (SEC-08.06)", () => {
  it("records the stored state as before, the new values as after, and the marker", async () => {
    const stored: Stored = { profile: onboardedProfile(1550, 150, 170, 55), plan: null };
    const session = signIn(stored);
    const before = goalState(stored);
    const asked = await put({ profileTargets: targets(1450) });
    await put({ profileTargets: targets(1450), confirmationToken: asked.body.confirmationToken });

    expect(session.storage.writes).toHaveLength(1);
    expect(stored.events).toEqual([expect.objectContaining({
      planId: null, before, after: targets(1450), approval: "user-confirmed",
    })]);
    expect(session.writes).toEqual([]);
  });

  it("leaves no approval and no change when the write fails", async () => {
    const stored: Stored = { profile: onboardedProfile(1550, 150, 170, 55), plan: null };
    signIn(stored);
    const asked = await put({ profileTargets: targets(1450) });
    const session = signIn(stored, { failWrites: true });
    const failed = await put({ profileTargets: targets(1450), confirmationToken: asked.body.confirmationToken });

    expect(failed.status).toBe(500);
    expect(session.storage.writes.map((call) => call.rpc)).toEqual(["save_profile_targets_with_history"]);
    expect(session.writes).toEqual([]);
    expect(stored.events ?? []).toEqual([]);
    expect(stored.profile?.calorie_target).toBe(1550);
  });
});
