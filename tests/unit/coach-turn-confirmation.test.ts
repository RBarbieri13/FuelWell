import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildDailyGoalContext, buildDefaultGoalPlan } from "@/lib/goal-context";
import { issueCoachConfirmationToken } from "@/lib/coach/confirmation";
import { makeSnapshot } from "./helpers";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getClaims: vi.fn(),
  currentUser: { id: "user-1" } as { id: string } | null,
  getTool: vi.fn(),
  persistCoachMutations: vi.fn(),
  insertSupabaseAudit: vi.fn(),
  writeAudit: vi.fn(),
  loadCoachDaySnapshot: vi.fn(),
  consumedConfirmationNonces: new Set<string>(),
}));

vi.mock("@/lib/coach/tool-transaction", async (original) => ({
  ...await original<typeof import("@/lib/coach/tool-transaction")>(),
  loadToolReceipt: vi.fn(async () => null),
  loadWorkoutDraft: vi.fn(async () => ({ plans: [] })),
  commitCoachTool: vi.fn(async (tx, _revision, _zone, _correlation, result, _ctx, goal) => {
    await mocks.persistCoachMutations(null, tx.owner, result.mutations, goal);
    return result;
  }),
}));

vi.mock("@/lib/coach/atomic-confirmation", () => ({
  readCoachActionRevision: vi.fn(async () => "revision-1"),
  saveCoachGroceryChange: vi.fn(async (...args) => mocks.persistCoachMutations(...args)),
  readCoachUndo: vi.fn(async () => null),
  checkCoachConfirmationUnused: vi.fn(async (action) => {
    if (mocks.consumedConfirmationNonces.has(action.nonceHash)) {
      throw new (await import("@/lib/coach/action-failure")).CoachConfirmationOutcome("used", "That confirmation was already used.");
    }
  }),
  commitCoachConfirmation: vi.fn(async (action, mutation, snapshot) => {
    if (mocks.consumedConfirmationNonces.has(action.nonceHash)) {
      throw new (await import("@/lib/coach/action-failure")).CoachConfirmationOutcome("used", "That confirmation was already used.");
    }
    mocks.consumedConfirmationNonces.add(action.nonceHash);
    if (mutation) mocks.persistCoachMutations(null, action.userId, [mutation], snapshot.goalContext);
  }),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ host: "fuelwell.test" })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@/lib/coach/knowledge", () => ({
  buildCoachKnowledgeBase: vi.fn(() => null),
  formatKnowledgeForPrompt: vi.fn(() => ""),
  mergeCoachKnowledge: vi.fn((_existing, next) => next),
  retrieveCoachKnowledge: vi.fn(() => []),
}));

vi.mock("@/lib/coach/registry", () => ({
  getTool: mocks.getTool,
  toAnthropicTools: vi.fn(() => []),
}));

vi.mock("@/lib/coach/tools", () => ({}));

vi.mock("@/lib/coach/audit", () => ({
  writeAudit: vi.fn(async (...args) => mocks.writeAudit(...args)),
}));

vi.mock("@/lib/coach/persistence", () => ({
  ensureConversation: vi.fn(async () => "conversation-1"),
  getSupabaseDayCents: vi.fn(async () => 0),
  loadRecentMessages: vi.fn(async () => ({ messages: [] })),
  insertSupabaseAudit: vi.fn(async (_supabase, row) => {
    mocks.insertSupabaseAudit(row);
  }),
  insertSupabaseUsage: vi.fn(async () => undefined),
  loadCoachKnowledge: vi.fn(async () => null),
  mergeProfilePreferences: vi.fn(async () => undefined),
  persistCoachKnowledge: vi.fn(async () => undefined),
  persistCoachMutations: vi.fn(async (...args) => {
    return mocks.persistCoachMutations(...args);
  }),
  saveCoachUploadedArtifacts: vi.fn(async () => undefined),
  saveMessages: vi.fn(async () => undefined),
}));

vi.mock("@/lib/coach/server-snapshot", () => ({
  loadCoachDaySnapshot: vi.fn(async (...args) => mocks.loadCoachDaySnapshot(...args)),
}));

beforeEach(() => {
  mocks.currentUser = { id: "user-1" };
  mocks.getClaims.mockReset().mockResolvedValue({ data: { claims: { sub: "user-1", session_id: "session-first" } }, error: null });
  mocks.createClient.mockReset();
  mocks.createClient.mockResolvedValue({
    auth: { getUser: vi.fn(async () => ({ data: { user: mocks.currentUser } })), getClaims: mocks.getClaims },
    from: vi.fn((table: string) => {
      if (table !== "coach_confirmation_uses") {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        insert: vi.fn(async (row: { nonce_hash: string }) => {
          if (mocks.consumedConfirmationNonces.has(row.nonce_hash)) {
            return { error: { code: "23505", message: "duplicate" } };
          }
          mocks.consumedConfirmationNonces.add(row.nonce_hash);
          return { error: null };
        }),
      };
    }),
  });
  mocks.getTool.mockReset();
  mocks.persistCoachMutations.mockReset();
  mocks.insertSupabaseAudit.mockReset();
  mocks.writeAudit.mockReset();
  mocks.loadCoachDaySnapshot.mockReset();
  mocks.consumedConfirmationNonces.clear();
  mocks.loadCoachDaySnapshot.mockImplementation(async () => {
    const snapshot = makeSnapshot({ profile: { displayName: "Server profile" } });
    snapshot.goalPlan = { ...buildDefaultGoalPlan({ goal: "gain" }), id: "server-goal-plan" };
    snapshot.goalContext = buildDailyGoalContext({ ...snapshot, goalPlan: snapshot.goalPlan });
    return snapshot;
  });
  process.env.ANTHROPIC_API_KEY = "test-confirm-secret";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fuelwell.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  vi.unstubAllEnvs();
});

describe("coach turn confirmation integrity", () => {
  it("rejects destructive confirmedTool requests without a server-issued token", async () => {
    const run = vi.fn(async () => ({
      modelResult: { deleted: { name: "Lunch" } },
      mutations: [{ kind: "remove_meal", mealId: "meal-1" as const }],
      persisted: true,
    }));
    mocks.getTool.mockReturnValue({
      name: "delete_meal",
      destructive: true,
      confirmationTarget: () => ({ state: "meal-1", label: "Delete lunch?" }),
      schema: z.object({ mealId: z.string() }),
      run,
    });

    const { POST } = await import("@/app/api/coach/turn/route");
    const response = await POST(
      new Request("https://fuelwell.test/api/coach/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fuelwell-expected-owner": "user-1" },
        body: JSON.stringify({
          conversationId: "conversation-1",
          messages: [{ role: "user", content: "Yes, delete it." }],
          snapshot: makeSnapshot(),
          confirmedTool: { name: "delete_meal", input: { mealId: "meal-1" } },
        }),
      }),
    );

    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain("couldn't verify that confirmation");
    expect(run).not.toHaveBeenCalled();
    expect(mocks.insertSupabaseAudit).toHaveBeenCalledWith(
      expect.objectContaining({ resultSummary: "rejected-confirmed-tool" }),
    );
  });

  it("fails closed for destructive preview confirmations", async () => {
    mocks.currentUser = null;
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "true");
    const run = vi.fn();
    mocks.getTool.mockReturnValue({
      name: "delete_meal",
      destructive: true,
      confirmationTarget: () => ({ state: "meal-1", label: "Delete lunch?" }),
      schema: z.object({ mealId: z.string() }),
      run,
    });
    const token = issueCoachConfirmationToken({
      sessionId: "session-first",
      userId: "fuelwell-preview-user",
      conversationId: null,
      toolName: "delete_meal",
      input: { mealId: "meal-1" },
      target: { date: new Date().toISOString().slice(0, 10), state: "meal-1", revision: "revision-1" },
      env: { ANTHROPIC_API_KEY: "test-confirm-secret" },
    });

    const { POST } = await import("@/app/api/coach/turn/route");
    const response = await POST(new Request("https://fuelwell.test/api/coach/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Delete it." }],
        snapshot: makeSnapshot(),
        confirmedTool: { name: "delete_meal", input: { mealId: "meal-1" }, token },
      }),
    }));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Sign in to confirm changes");
    expect(run).not.toHaveBeenCalled();
    expect(mocks.writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({ resultSummary: "rejected-preview-destructive-tool" }),
    );
  });

  it("executes destructive confirmations only with a matching token and uses the server goal context", async () => {
    const run = vi.fn(async () => ({
      modelResult: { deleted: { name: "Lunch" } },
      mutations: [{ kind: "remove_meal", mealId: "meal-1" as const }],
      persisted: true,
    }));
    mocks.getTool.mockReturnValue({
      name: "delete_meal",
      destructive: true,
      confirmationTarget: () => ({ state: "meal-1", label: "Delete lunch?" }),
      schema: z.object({ mealId: z.string() }),
      run,
    });

    const token = issueCoachConfirmationToken({
      sessionId: "session-first",
      userId: "user-1",
      conversationId: "conversation-1",
      toolName: "delete_meal",
      input: { mealId: "meal-1" },
      target: { date: new Date().toISOString().slice(0, 10), state: "meal-1", revision: "revision-1" },
      env: { ANTHROPIC_API_KEY: "test-confirm-secret" },
    });

    const { POST } = await import("@/app/api/coach/turn/route");
    const response = await POST(
      new Request("https://fuelwell.test/api/coach/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fuelwell-expected-owner": "user-1" },
        body: JSON.stringify({
          conversationId: "conversation-1",
          messages: [{ role: "user", content: "Yes, delete it." }],
          snapshot: makeSnapshot({
            goalPlan: { ...buildDefaultGoalPlan({ goal: "lose" }), id: "client-goal-plan" },
          }),
          confirmedTool: {
            name: "delete_meal",
            input: { mealId: "meal-1" },
            token,
          },
        }),
      }),
    );

    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain("Done. I deleted Lunch");
    expect(run).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      snapshot: expect.objectContaining({ profile: { displayName: "Server profile" } }),
    }));
    expect(run).toHaveBeenCalledOnce();
    expect(mocks.persistCoachMutations).toHaveBeenCalled();
    expect(mocks.persistCoachMutations.mock.calls[0][3]).toMatchObject({
      goalPlan: { id: "server-goal-plan" },
    });

    const replay = await POST(
      new Request("https://fuelwell.test/api/coach/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fuelwell-expected-owner": "user-1" },
        body: JSON.stringify({
          conversationId: "conversation-1",
          messages: [{ role: "user", content: "Yes, delete it again." }],
          snapshot: makeSnapshot(),
          confirmedTool: {
            name: "delete_meal",
            input: { mealId: "meal-1" },
            token,
          },
        }),
      }),
    );
    expect(await replay.text()).toContain("confirmation was already used");
    expect(run).toHaveBeenCalledOnce();
  });
});

describe("signed-in Coach turns", () => {
  function submit(confirmedTool?: Record<string, unknown>, owner = "user-1") {
    return new Request("https://fuelwell.test/api/coach/turn", {
      method: "POST",
      headers: { "content-type": "application/json", "x-fuelwell-expected-owner": owner },
      body: JSON.stringify({
        conversationId: "conversation-1",
        messages: [{ role: "user", content: "Review this action." }],
        confirmedTool,
      }),
    });
  }

  it("stops on an account transition or failed context read", async () => {
    const { POST } = await import("@/app/api/coach/turn/route");
    expect((await POST(submit(undefined, "previous-account"))).status).toBe(409);
    expect(mocks.loadCoachDaySnapshot).not.toHaveBeenCalled();
    mocks.loadCoachDaySnapshot.mockRejectedValueOnce(new Error("storage unavailable"));
    expect((await POST(submit())).status).toBe(503);
    expect(mocks.getTool).not.toHaveBeenCalled();
  });

  it("rejects an earlier login's approval after the same owner signs back in", async () => {
    const run = vi.fn();
    mocks.getTool.mockReturnValue({
      name: "edit_meal", destructive: true, schema: z.object({}),
      confirmationTarget: () => ({ state: "lunch", label: "Edit lunch?" }), run,
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const action = { name: "edit_meal", input: {} };
    const proposal = await (await POST(submit({ ...action, mode: "propose" }))).text();
    const token = JSON.parse(proposal.split("\n")[0].slice("data: ".length)).token;
    expect(token).toBeTruthy();
    mocks.currentUser = null;
    expect((await POST(submit({ ...action, token }))).status).toBe(401);
    mocks.currentUser = { id: "user-1" };
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1", session_id: "session-next" } }, error: null });
    for (const mode of [undefined, "cancel"]) {
      expect(await (await POST(submit({ ...action, token, mode }))).text()).toContain("fresh card");
    }
    expect(run).not.toHaveBeenCalled();
    expect(mocks.consumedConfirmationNonces.size).toBe(0);
  });

  it.each([
    { data: { claims: { sub: "other-owner", session_id: "session-first" } }, error: null },
    { data: { claims: { sub: "user-1" } }, error: null },
    { data: null, error: { message: "claims unavailable" } },
  ])("refuses to issue a card without verified claims matching the owner", async (claims) => {
    mocks.getClaims.mockResolvedValue(claims);
    mocks.getTool.mockReturnValue({
      name: "edit_meal", destructive: true, schema: z.object({}),
      confirmationTarget: () => ({ state: "lunch", label: "Edit lunch?" }), run: vi.fn(),
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const body = await (await POST(submit({ name: "edit_meal", input: {}, mode: "propose" }))).text();
    expect(body).not.toContain("confirm_required");
    expect(mocks.persistCoachMutations).not.toHaveBeenCalled();
  });

  it("shows a tool's explained refusal and issues no card", async () => {
    mocks.getTool.mockReturnValue({
      name: "update_goal_plan", destructive: true, schema: z.object({}),
      confirmationTarget: () => ({ refusal: "Not saved, because these targets do not agree." }), run: vi.fn(),
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const body = await (await POST(submit({ name: "update_goal_plan", input: {}, mode: "propose" }))).text();
    expect(body).toContain("Not saved, because these targets do not agree.");
    expect(body).not.toContain("confirm_required");
    expect(mocks.persistCoachMutations).not.toHaveBeenCalled();
  });

  it("never confirms a plan the tool now refuses, even when the token matches a target with no state", async () => {
    // A refusal has no state, so this token's target hash still matches: only the route's guard stops run.
    let refused = false;
    const run = vi.fn();
    mocks.getTool.mockReturnValue({
      name: "update_goal_plan", destructive: true, schema: z.object({}),
      confirmationTarget: () => refused
        ? { refusal: "Not saved, because these targets do not agree." }
        : { state: undefined, label: "Apply goal changes?" },
      run,
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const action = { name: "update_goal_plan", input: {} };
    const proposal = await (await POST(submit({ ...action, mode: "propose" }))).text();
    const token = JSON.parse(proposal.split("\n")[0].slice("data: ".length)).token;
    expect(token).toBeTruthy();
    refused = true;
    const body = await (await POST(submit({ ...action, token }))).text();
    expect(body).toContain("couldn't verify that confirmation");
    expect(run).not.toHaveBeenCalled();
    expect(mocks.consumedConfirmationNonces.size).toBe(0);
    expect(mocks.persistCoachMutations).not.toHaveBeenCalled();
    expect(mocks.insertSupabaseAudit).toHaveBeenCalledWith(
      expect.objectContaining({ resultSummary: "rejected-confirmed-tool", args: { reason: "missing_target" } }),
    );
  });

  it("binds proposals to the current target and durably consumes cancellations", async () => {
    let target = "first version";
    const run = vi.fn();
    mocks.getTool.mockReturnValue({
      name: "edit_meal", destructive: true, schema: z.object({}),
      confirmationTarget: () => ({ state: target, label: "Edit lunch?" }), run,
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const action = { name: "edit_meal", input: {} };
    const proposal = await (await POST(submit({ ...action, mode: "propose" }))).text();
    const token = JSON.parse(proposal.split("\n")[0].slice("data: ".length)).token;
    expect(token).toBeTruthy();
    target = "updated lunch";
    expect(await (await POST(submit({ ...action, token }))).text()).toContain("fresh card");
    expect(await (await POST(submit({ ...action, token, mode: "cancel" }))).text()).toContain("Dismissed, nothing changed.");
    target = "first version";
    expect(await (await POST(submit({ ...action, token }))).text()).toContain("already used");
    expect(run).not.toHaveBeenCalled();
  });

  it("emits no save receipt or mutation when persistence fails", async () => {
    mocks.getTool.mockReturnValue({
      name: "add_grocery_item", schema: z.object({}),
      run: async () => ({
        modelResult: { name: "Oats" }, persisted: true,
        mutations: [{ kind: "set_grocery", items: [] }],
      }),
    });
    mocks.persistCoachMutations.mockRejectedValueOnce(new Error("write failed"));
    const { POST } = await import("@/app/api/coach/turn/route");
    const response = await POST(submit({ name: "add_grocery_item", input: {} }));
    const events = await response.text();
    expect(events).toContain("couldn't apply");
    expect(events).not.toContain('"type":"mutation"');
    expect(events).not.toContain("I added");
    expect(mocks.insertSupabaseAudit).toHaveBeenCalledWith(expect.objectContaining({ resultSummary: "mutation-requested" }));
    expect(mocks.insertSupabaseAudit).not.toHaveBeenCalledWith(expect.objectContaining({ resultSummary: "mutation-saved" }));
  });
});
