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
const ACTIVE = goalPlan(2400).id;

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

// The database reads a plan id as a uuid, and Postgres takes each of these spellings as the
// active plan's id, so a pause or completion sent with one of them takes that plan out of force.
describe("the active plan cannot be paused or completed unconfirmed by spelling its id differently (SEC-08.02)", () => {
  // Active plan 2400 kcal, profile 1500 kcal: taking the plan out of force moves the day to 1500.
  const stored = (): Stored => ({ profile: onboardedProfile(1500), plan: planRow(goalPlan(2400)) });
  const spellings = [
    ["upper case", ACTIVE.toUpperCase()],
    ["no hyphens", ACTIVE.replaceAll("-", "")],
    ["braces", `{${ACTIVE}}`],
    ["a hyphen after every four digits", ACTIVE.replaceAll("-", "").replace(/(.{4})(?!$)/g, "$1-")],
    ["mixed case without hyphens in braces", `{${ACTIVE.replaceAll("-", "").slice(0, 16).toUpperCase()}${ACTIVE.replaceAll("-", "").slice(16)}}`],
  ] as const;
  const cases = (["paused", "completed"] as const).flatMap((status) =>
    spellings.map(([name, id]) => [status, name, id] as const));

  it.each(["paused", "completed"])("asks before the active plan is %s under its stored spelling", async (status) => {
    signIn(stored());
    const result = await put({ goalPlan: { ...goalPlan(2400), status } });

    expect(result.status).toBe(409);
    expect(result.body.confirmationRequired).toBe(true);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });

  it.each(cases)("does not save the active plan %s with its id in %s", async (status, _name, id) => {
    const session = signIn(stored());
    const result = await put({ goalPlan: { ...goalPlan(2400), id, status } });

    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(result.status).toBeLessThan(500);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
    expect(session.storage.writes).toEqual([]);
  });

  it("does not accept a confirmation issued for the stored spelling on another spelling", async () => {
    signIn(stored());
    const paused = { ...goalPlan(2400), status: "paused" };
    const asked = await put({ goalPlan: paused });
    const result = await put({ goalPlan: { ...paused, id: ACTIVE.toUpperCase() }, confirmationToken: asked.body.confirmationToken });

    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(result.status).toBeLessThan(500);
    expect(mocks.persistGoalPlan).not.toHaveBeenCalled();
  });
});
