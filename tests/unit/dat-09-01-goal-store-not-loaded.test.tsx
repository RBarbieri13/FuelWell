// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDefaultGoalPlan, type GoalPlan, type IntegrationDailySummary } from "@/lib/goal-context";

type Session = { user: { id: string } } | null;

// `down` is the browser auth client failing to reach the auth server: the
// lookup errors and auth-js reports the session it could not load as none.
const auth = vi.hoisted(() => ({
  down: false,
  signedOut: false,
  listeners: [] as ((event: string, session: Session) => void)[],
  reads: [] as string[],
}));

const STORED_PLAN_ROW = {
  id: "0b4f8f0e-5a57-4c0f-9d0e-6f1f2f3a4b5c", primary_goal: "gain", goal_reason: "Build strength.",
  target_weight_kg: null, weekly_rate_kg: null, protein_strategy: "high-protein", training_priority: "strength",
  calorie_floor: 2600, calorie_ceiling: 3200, macro_targets: { calories: 2900, protein: 190, carbs: 330, fat: 90 },
  adaptation_policy: "conservative", status: "active", updated_at: "2026-12-03T12:00:00.000Z",
};

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => {
        if (auth.down) {
          return { data: { user: null }, error: Object.assign(new Error("fetch failed"), { name: "AuthRetryableFetchError", status: 0 }) };
        }
        return auth.signedOut ? { data: { user: null }, error: null } : { data: { user: { id: "user-a" } }, error: null };
      },
      onAuthStateChange: (callback: (event: string, session: Session) => void) => {
        auth.listeners.push(callback);
        void Promise.resolve().then(() => callback("INITIAL_SESSION", auth.down || auth.signedOut ? null : { user: { id: "user-a" } }));
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
    from: (table: string) => {
      auth.reads.push(table);
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({
          data: table === "goal_plans" ? STORED_PLAN_ROW : table === "profiles" ? { goal: "gain" } : null, error: null,
        }),
      };
      return builder;
    },
  }),
}));

import { GoalContextSync } from "@/lib/goal-context-sync";
import {
  configureSignedOutGoalContext,
  getGoalContextSnapshot,
  setGoalPlan,
  setIntegrationSummary,
} from "@/lib/use-goal-context";

const NOT_LOADED_NOTICE = "We could not confirm your account just now, so your goal plan was not loaded. Refresh to retry.";
const edited: GoalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: STORED_PLAN_ROW.id };
const connected: IntegrationDailySummary = {
  provider: "garmin", status: "connected", date: "2026-12-03", sourceLabel: "Garmin Connect", steps: 8200,
};

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

async function openApp() {
  render(<GoalContextSync />);
  await settle();
}

const notice = () => screen.queryByRole("alert")?.textContent ?? null;

beforeEach(() => {
  auth.down = false;
  auth.signedOut = false;
  auth.listeners = [];
  auth.reads = [];
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
  vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { goalPlan?: GoalPlan; integrationSummary?: IntegrationDailySummary };
    return new Response(JSON.stringify({ ...body, userId: "user-a" }), { status: 200, headers: { "content-type": "application/json" } });
  }));
});

afterEach(() => {
  cleanup();
  configureSignedOutGoalContext();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("DAT-09.01 goal store while the browser cannot confirm the account", () => {
  it("says the plan was not loaded, reads nothing and does not present the placeholder as the member's plan", async () => {
    auth.down = true;
    await openApp();

    expect(notice()).toBe(NOT_LOADED_NOTICE);
    expect(notice()).not.toMatch(/sign in|expired/i);
    expect(getGoalContextSnapshot().goalPlanLoaded).toBe(false);
    expect(getGoalContextSnapshot().integrationLoaded).toBe(false);
    expect(auth.reads).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a goal plan edit with did-not-load wording and sends nothing", async () => {
    auth.down = true;
    await openApp();

    let saved: boolean | undefined;
    await act(async () => { saved = await setGoalPlan(edited); });

    expect(saved).toBe(false);
    expect(notice()).toBe("Your goal plan did not load, so this change was not saved. Refresh to retry.");
    expect(notice()).not.toMatch(/sign in/i);
    expect(getGoalContextSnapshot().goalPlan.id).not.toBe(edited.id);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses an activity connection change with did-not-load wording and sends nothing", async () => {
    auth.down = true;
    await openApp();

    let saved: boolean | undefined;
    await act(async () => { saved = await setIntegrationSummary(connected); });

    expect(saved).toBe(false);
    expect(notice()).toBe("Your activity connection did not load, so this change was not saved. Refresh to retry.");
    expect(notice()).not.toMatch(/sign in/i);
    expect(getGoalContextSnapshot().integrationSummary.status).toBe("disconnected");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("loads the stored plan and saves again once a later auth event confirms the account", async () => {
    auth.down = true;
    await openApp();
    expect(getGoalContextSnapshot().goalPlanLoaded).toBe(false);

    auth.down = false;
    await act(async () => { auth.listeners.forEach((listener) => listener("TOKEN_REFRESHED", { user: { id: "user-a" } })); });
    await settle();

    expect(notice()).toBeNull();
    expect(getGoalContextSnapshot().goalPlanLoaded).toBe(true);
    expect(getGoalContextSnapshot().goalPlan).toMatchObject({ id: STORED_PLAN_ROW.id, primaryGoal: "gain", calorieFloor: 2600 });

    let saved: boolean | undefined;
    await act(async () => { saved = await setGoalPlan(edited); });
    expect(saved).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the sign-in wording for a confirmed sign-out", async () => {
    auth.signedOut = true;
    await openApp();

    expect(notice()).toBeNull();
    expect(getGoalContextSnapshot().goalPlanLoaded).toBe(false);
    let saved: boolean | undefined;
    await act(async () => { saved = await setGoalPlan(edited); });
    expect(saved).toBe(false);
    expect(notice()).toBe("Sign in again before changing your goal plan.");
  });

  it("reads the stored plan and marks it loaded when the account is confirmed", async () => {
    await openApp();
    expect(getGoalContextSnapshot().goalPlanLoaded).toBe(true);
    expect(auth.reads.sort()).toEqual(["goal_plans", "integration_daily_summaries", "profiles"]);
  });
});
