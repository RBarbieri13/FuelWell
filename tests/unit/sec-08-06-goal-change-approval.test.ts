import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, goalPlan, onboardedProfile, planRow, putRequest, type Stored } from "./sec-08-02-goal-gate-fixture";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  persistGoalPlan: vi.fn(),
  persistIntegrationSummary: vi.fn(),
}));

vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/coach/persistence", () => ({
  persistGoalPlan: mocks.persistGoalPlan,
  persistIntegrationSummary: mocks.persistIntegrationSummary,
}));

import { PUT } from "@/app/api/user-state/goal-context/route";
import {
  GoalChangeConfirmationRequiredError,
  updateProfileAndVerify,
  type ProfileUpdateClient,
} from "@/lib/profile-preferences";

const USER = "11111111-1111-4111-8111-111111111111";
const APPROVAL = "User-confirmed high-impact goal change";

function signIn(stored: Stored, options?: Parameters<typeof fakeSupabase>[2]) {
  const session = fakeSupabase(USER, stored, options);
  mocks.createClient.mockResolvedValue(session.client);
  return session;
}

async function put(body: Record<string, unknown>, headers?: Record<string, string>) {
  const response = await PUT(putRequest({ expectedUserId: USER, ...body }, headers));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a confirmed high-impact goal plan change leaves an approval record", () => {
  it("writes once, through the goal history function, with who, before and after", async () => {
    const stored: Stored = { profile: onboardedProfile(), plan: planRow(goalPlan(2200)) };
    mocks.persistGoalPlan.mockImplementation(async (_client, _userId, plan) => {
      stored.plan = planRow(plan);
      return plan;
    });
    signIn(stored);
    const proposed = goalPlan(1700);
    const asked = await put({ goalPlan: proposed });
    expect(asked.status).toBe(409);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();

    const confirmed = await put(
      { goalPlan: proposed, confirmationToken: asked.body.confirmationToken },
      { "idempotency-key": "5d3c1b7e-0a7c-4a53-9d5a-6a1a6e0c9f10" },
    );

    expect(confirmed.status).toBe(200);
    expect(confirmed.body).toMatchObject({ userId: USER, goalPlan: { macroTargets: { calories: 1700 } } });
    expect(mocks.persistGoalPlan).toHaveBeenCalledTimes(1);
    const [, owner, saved, reason, key] = mocks.persistGoalPlan.mock.calls[0];
    expect(owner).toBe(USER);
    expect(saved).toEqual(proposed);
    expect(key).toBe("5d3c1b7e-0a7c-4a53-9d5a-6a1a6e0c9f10");
    expect(reason).toContain(APPROVAL);
    expect(reason).toContain('"calories":2200');
    expect(reason).toContain('"calorieFloor":1850');
  });

  it("keeps the plain history reason for a change that needed no confirmation", async () => {
    mocks.persistGoalPlan.mockImplementation(async (_client, _userId, plan) => plan);
    signIn({ profile: onboardedProfile(), plan: planRow(goalPlan(2200)) });
    const result = await put({ goalPlan: goalPlan(2250, 165, 225, 72, 1850, 2600) });

    expect(result.status).toBe(200);
    expect(mocks.persistGoalPlan.mock.calls[0][3]).toBe("User goal context update");
  });
});

describe("a confirmed high-impact profile target change leaves an approval record", () => {
  const targets = { calories: 1700, protein: 150, carbs: 170, fat: 55 };

  it("records the approval in goal_events before it changes the profile", async () => {
    const session = signIn({ profile: onboardedProfile(), plan: null });
    const asked = await put({ profileTargets: targets });
    expect(asked.status).toBe(409);
    expect(session.writes).toEqual([]);

    const confirmed = await put({ profileTargets: targets, confirmationToken: asked.body.confirmationToken });

    expect(confirmed.status).toBe(200);
    expect(session.writes.map((write) => write.table + ":" + write.op)).toEqual(["goal_events:insert", "profiles:update"]);
    expect(session.writes[0].payload).toMatchObject({
      user_id: USER,
      goal_plan_id: null,
      event_type: "updated",
      before_jsonb: { calories: 2200, protein: 160, carbs: 220, fat: 70 },
      after_jsonb: targets,
    });
    expect((session.writes[0].payload as { reason: string }).reason).toContain(APPROVAL);
    expect(session.writes[1].payload).toEqual({
      calorie_target: 1700, protein_target: 150, carbs_target: 170, fat_target: 55,
    });
  });

  it("withdraws the approval record when the profile write fails", async () => {
    const stored: Stored = { profile: onboardedProfile(), plan: null };
    signIn(stored);
    const asked = await put({ profileTargets: targets });
    const session = signIn(stored, { failProfileUpdate: true });

    const confirmed = await put({ profileTargets: targets, confirmationToken: asked.body.confirmationToken });

    expect(confirmed.status).toBe(500);
    expect(session.writes.map((write) => write.table + ":" + write.op))
      .toEqual(["goal_events:insert", "profiles:update", "goal_events:delete"]);
  });

  it("writes no approval record for a change that needed no confirmation", async () => {
    const session = signIn({ profile: onboardedProfile(), plan: null });
    const result = await put({ profileTargets: { calories: 2150, protein: 165, carbs: 215, fat: 68 } });

    expect(result.status).toBe(200);
    expect(session.writes.map((write) => write.table + ":" + write.op)).toEqual(["profiles:update"]);
  });
});

describe("the browser profile writer sends daily targets through the gated route", () => {
  const values = {
    display_name: "Robby", weight_kg: 80,
    calorie_target: 1700, protein_target: 150, carbs_target: 170, fat_target: 55,
  };

  function profileClient() {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { id: USER, ...values }, error: null });
    const select = vi.fn(() => ({ maybeSingle }));
    const eq = vi.fn(() => ({ select }));
    const update = vi.fn<(values: Record<string, unknown>) => { eq: typeof eq }>(() => ({ eq }));
    return { client: { from: vi.fn(() => ({ update })) } as ProfileUpdateClient, update };
  }

  function stubFetch(status: number, body: unknown) {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async () => new Response(JSON.stringify(body), { status }),
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("never writes target columns to the table directly", async () => {
    const fetchMock = stubFetch(200, { userId: USER, profileTargets: {} });
    const { client, update } = profileClient();

    await updateProfileAndVerify(client, USER, values);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/user-state/goal-context");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      expectedUserId: USER, profileTargets: { calories: 1700, protein: 150, carbs: 170, fat: 55 },
    });
    expect(update).toHaveBeenCalledWith({ display_name: "Robby", weight_kg: 80 });
  });

  it("stops before any profile write when the server asks for confirmation", async () => {
    stubFetch(409, {
      error: "Confirm this change.", confirmationRequired: true, confirmationToken: "token-1",
      expiresAt: "2026-12-03T12:10:00.000Z", summary: "Daily calories: 2200 kcal to 1700 kcal.",
      changes: ["Daily calories: 2200 kcal to 1700 kcal"],
    });
    const { client, update } = profileClient();

    const failure = await updateProfileAndVerify(client, USER, values).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(GoalChangeConfirmationRequiredError);
    expect((failure as GoalChangeConfirmationRequiredError).confirmation).toEqual({
      token: "token-1", expiresAt: "2026-12-03T12:10:00.000Z",
      summary: "Daily calories: 2200 kcal to 1700 kcal.", changes: ["Daily calories: 2200 kcal to 1700 kcal"],
      targets: { calories: 1700, protein: 150, carbs: 170, fat: 55 },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("resends the same targets with the confirmation token", async () => {
    const fetchMock = stubFetch(200, { userId: USER, profileTargets: {} });
    const { client } = profileClient();

    await updateProfileAndVerify(client, USER, values, values, "token-1");

    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toMatchObject({ confirmationToken: "token-1" });
  });

  it("stops when the route refuses the targets or answers for another account", async () => {
    const { client, update } = profileClient();
    stubFetch(400, { error: "Daily targets are outside the allowed range." });
    await expect(updateProfileAndVerify(client, USER, values)).rejects.toThrow("outside the allowed range");
    stubFetch(200, { userId: "someone-else", profileTargets: {} });
    await expect(updateProfileAndVerify(client, USER, values)).rejects.toThrow("different account");
    expect(update).not.toHaveBeenCalled();
  });

  it("leaves a profile save with no target columns on the direct path", async () => {
    const fetchMock = stubFetch(500, {});
    const { client, update } = profileClient();

    await updateProfileAndVerify(client, USER, { display_name: "Robby" });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ display_name: "Robby" });
  });
});
