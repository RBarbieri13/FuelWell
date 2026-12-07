import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, goalPlan, onboardedProfile, planRow, putRequest, type Stored } from "./sec-08-02-goal-gate-fixture";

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

import { PUT } from "@/app/api/user-state/goal-context/route";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_PLAN = "7a1e5c3b-2d4f-4b6a-9c8e-0f1a2b3c4d5e";

function signIn(stored: Stored) {
  const session = fakeSupabase(USER, stored);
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
  mocks.persistGoalPlan.mockImplementation(async (_client, _userId, plan) => plan);
});

describe("a goal plan change is assessed on the targets in force after the write (SEC-08.02)", () => {
  // Active plan 2400 kcal, profile 1500 kcal: taking the plan out of force moves the day to 1500.
  const stored = (): Stored => ({ profile: onboardedProfile(1500), plan: planRow(goalPlan(2400)) });

  it.each(["paused", "completed"])("asks before the active plan is %s, with the profile targets as the result", async (status) => {
    signIn(stored());
    const result = await put({ goalPlan: { ...goalPlan(2400), status } });

    expect(result.status).toBe(409);
    expect(result.body.confirmationRequired).toBe(true);
    expect(String(result.body.summary)).toContain("Daily calories: 2,400 kcal to 1,500 kcal");
    expect(String(result.body.summary)).toContain("Calorie floor: 2,050 kcal to none");
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("asks for the default-plan id too, which the database resolves to the active plan", async () => {
    signIn(stored());
    const result = await put({ goalPlan: { ...goalPlan(2400), id: "goal-default-1", status: "paused" } });

    expect(result.status).toBe(409);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("writes the confirmed pause as a confirmed change", async () => {
    signIn(stored());
    const paused = { ...goalPlan(2400), status: "paused" };
    const asked = await put({ goalPlan: paused });
    const confirmed = await put({ goalPlan: paused, confirmationToken: asked.body.confirmationToken });

    expect(confirmed.status).toBe(200);
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
    expect(mocks.persistGoalPlan.mock.calls[0][4]).toMatchObject({ confirmed: true });
    expect(String(mocks.persistGoalPlan.mock.calls[0][3])).toContain("User-confirmed high-impact goal change");
  });

  it("needs no confirmation for a plan that is not active and does not replace the active one", async () => {
    signIn(stored());
    const result = await put({ goalPlan: { ...goalPlan(1700), id: OTHER_PLAN, status: "paused" } });

    expect(result.status).toBe(200);
    expect(mocks.persistGoalPlan.mock.calls[0][4]).toMatchObject({ confirmed: false });
  });
});

describe("a confirmation is bound to the whole plan it was issued for (SEC-08.02)", () => {
  // 2200 kcal stored, 1700 kcal proposed; every variant below keeps the same six target numbers.
  const stored = (): Stored => ({ profile: onboardedProfile(), plan: planRow(goalPlan(2200)) });
  const drastic = goalPlan(1700);

  it.each([
    ["another plan id", { id: OTHER_PLAN }],
    ["another primary goal", { primaryGoal: "gain" }],
    ["another weekly rate", { weeklyRateKg: 1.5 }],
    ["another target weight", { targetWeightKg: 40 }],
    ["another status", { status: "completed" }],
    ["another reason", { goalReason: "Something else." }],
    ["every field at once", { id: OTHER_PLAN, primaryGoal: "gain", weeklyRateKg: 1.5, targetWeightKg: 40 }],
  ])("refuses the token for %s", async (_name, difference) => {
    signIn(stored());
    const asked = await put({ goalPlan: drastic });
    expect(asked.status).toBe(409);

    const result = await put({ goalPlan: { ...drastic, ...difference }, confirmationToken: asked.body.confirmationToken });

    expect(result.status).toBe(409);
    expect(result.body.confirmationRequired).toBe(true);
    expect(result.body.confirmationToken).not.toBe(asked.body.confirmationToken);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("writes no approval when the token rides on a plan that changes nothing in force", async () => {
    signIn(stored());
    const asked = await put({ goalPlan: drastic });
    const result = await put({
      goalPlan: { ...drastic, id: OTHER_PLAN, primaryGoal: "gain", weeklyRateKg: 1.5, targetWeightKg: 40, status: "paused" },
      confirmationToken: asked.body.confirmationToken,
    });

    expect(result.status).toBe(200);
    expect(mocks.persistGoalPlan.mock.calls[0][3]).toBe("User goal context update");
    expect(mocks.persistGoalPlan.mock.calls[0][4]).toMatchObject({ confirmed: false });
  });

  it("accepts the token for the same plan sent with a later timestamp", async () => {
    signIn(stored());
    const asked = await put({ goalPlan: drastic });
    const result = await put({
      goalPlan: { ...drastic, updatedAt: "2026-12-03T12:04:00.000Z" }, confirmationToken: asked.body.confirmationToken,
    });

    expect(result.status).toBe(200);
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
  });
});
