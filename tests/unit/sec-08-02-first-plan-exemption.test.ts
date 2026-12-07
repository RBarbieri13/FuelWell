import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fakeSupabase, goalPlan, newProfile, onboardedProfile, planRow, putRequest, type Stored,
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

import { PUT } from "@/app/api/user-state/goal-context/route";

const USER = "11111111-1111-4111-8111-111111111111";
const targets = (calories: number) => ({ calories, protein: 150, carbs: 250, fat: 65 });
const plan = (calories: number, status = "active") => ({ ...goalPlan(calories, 160, 220, 70, 1200, 2750), status });

function signIn(stored: Stored) {
  const session = fakeSupabase(USER, stored);
  mocks.createClient.mockResolvedValue(session.client);
  mocks.createServiceClient.mockReturnValue(session.storage.client);
  // The plan save is stood in for here: it stores the plan the way the database function does.
  mocks.persistGoalPlan.mockImplementation(async (_client, _userId, saved: ReturnType<typeof plan>) => {
    if (saved.status === "active") stored.plan = planRow(saved);
    else if (stored.plan?.json.id === saved.id) stored.plan = null;
    stored.hadPlan = true;
    return saved;
  });
  return session;
}

async function put(body: Record<string, unknown>) {
  const response = await PUT(putRequest({ expectedUserId: USER, ...body }));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("only a true first target write goes through without confirmation (SEC-08.02)", () => {
  it("asks from the second change on for an account that never finished onboarding", async () => {
    const stored: Stored = { profile: newProfile(), plan: null };
    signIn(stored);

    const statuses: number[] = [];
    for (const calories of [3000, 1200, 3500]) statuses.push((await put({ profileTargets: targets(calories) })).status);

    expect(statuses).toEqual([200, 409, 409]);
    expect(stored.profile).toMatchObject({ calorie_target: 3000, onboarding_complete: false });
    expect(stored.events).toHaveLength(1);
  });

  it("asks when the stored targets are no longer the defaults, finished onboarding or not", async () => {
    const stored: Stored = { profile: { ...onboardedProfile(2200), onboarding_complete: false }, plan: null };
    signIn(stored);
    const result = await put({ profileTargets: targets(1700) });

    expect(result.status).toBe(409);
    expect(String(result.body.summary)).toContain("Daily calories: 2,200 kcal to 1,700 kcal");
    expect(stored.profile?.calorie_target).toBe(2200);
  });

  it("asks when the account has goal history or ever had a plan, even with the default targets back", async () => {
    const history = { id: "9d0c2f5e-0000-4000-8000-000000000001", planId: null, reason: "earlier", before: {}, after: {}, approval: null };
    for (const stored of [
      { profile: newProfile(), plan: null, events: [history] },
      { profile: newProfile(), plan: null, hadPlan: true },
    ] satisfies Stored[]) {
      signIn(stored);
      expect((await put({ profileTargets: targets(3000) })).status).toBe(409);
      expect((await put({ goalPlan: goalPlan(3000, 200, 380, 100) })).status).toBe(409);
      expect(stored.profile.calorie_target).toBe(2000);
    }
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it("writes a new account's first targets and completes onboarding in the same save", async () => {
    const stored: Stored = { profile: newProfile(), plan: null };
    const session = signIn(stored);
    const first = await put({ profileTargets: targets(3000), completeOnboarding: true });

    expect(first.status).toBe(200);
    expect(session.storage.writes).toEqual([{
      rpc: "save_profile_targets_with_history",
      args: expect.objectContaining({ p_owner: USER, p_targets: targets(3000), p_confirmed: false, p_complete_onboarding: true }),
    }]);
    expect(stored.profile).toMatchObject({ calorie_target: 3000, onboarding_complete: true });
    expect(session.writes).toEqual([]);
    expect((await put({ profileTargets: targets(1200) })).status).toBe(409);
  });

  it("writes a new account's first plan without confirmation and asks for the next large change", async () => {
    const stored: Stored = { profile: newProfile(), plan: null };
    signIn(stored);

    expect((await put({ goalPlan: plan(2700) })).status).toBe(200);
    expect((await put({ goalPlan: plan(1300) })).status).toBe(409);
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
  });
});

describe("pausing a plan does not remove the confirmation for a later change (SEC-08.02)", () => {
  const account = (): Stored => ({
    profile: { ...onboardedProfile(1500), onboarding_complete: false }, plan: planRow(plan(2400)),
  });

  it("asks for the pause itself, so the same change is still asked for afterwards", async () => {
    const stored = account();
    signIn(stored);

    const statuses = [
      (await put({ goalPlan: plan(1300) })).status,
      (await put({ goalPlan: plan(2400, "paused") })).status,
      (await put({ goalPlan: plan(1300) })).status,
    ];

    expect(statuses).toEqual([409, 409, 409]);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(stored.plan?.macro_targets.calories).toBe(2400);
  });

  it("measures the next change against the profile targets once a confirmed pause is stored", async () => {
    const stored = account();
    signIn(stored);
    const asked = await put({ goalPlan: plan(2400, "paused") });
    expect(String(asked.body.summary)).toContain("Daily calories: 2,400 kcal to 1,500 kcal");

    expect((await put({ goalPlan: plan(2400, "paused"), confirmationToken: asked.body.confirmationToken })).status).toBe(200);
    expect(stored.plan).toBeNull();

    const next = await put({ goalPlan: plan(1300) });
    expect(next.status).toBe(409);
    expect(String(next.body.summary)).toContain("Daily calories: 1,500 kcal to 1,300 kcal");
    expect((await put({ profileTargets: targets(1300) })).status).toBe(409);
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
  });
});
