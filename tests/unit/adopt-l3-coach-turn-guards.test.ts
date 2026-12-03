import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildDailyGoalContext, buildDefaultGoalPlan } from "@/lib/goal-context";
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
  commitCoachTool: vi.fn(),
}));

vi.mock("@/lib/coach/tool-transaction", async (original) => ({
  ...await original<typeof import("@/lib/coach/tool-transaction")>(),
  loadToolReceipt: vi.fn(async () => null),
  loadWorkoutDraft: vi.fn(async () => ({ plans: [] })),
  commitCoachTool: vi.fn(async (...args: unknown[]) => mocks.commitCoachTool(...args)),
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
  mocks.commitCoachTool.mockReset();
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


function submit(confirmedTool: Record<string, unknown>) {
  return new Request("https://fuelwell.test/api/coach/turn", {
    method: "POST",
    headers: { "content-type": "application/json", "x-fuelwell-expected-owner": "user-1" },
    body: JSON.stringify({ conversationId: "conversation-1", messages: [{ role: "user", content: "Add oats" }], confirmedTool }),
  });
}

describe("post-commit write failures", () => {
  function stubGroceryTool() {
    mocks.getTool.mockReturnValue({
      name: "add_grocery_item", schema: z.object({}),
      run: async () => ({ modelResult: { name: "Oats" }, persisted: true, mutations: [{ kind: "set_grocery", items: [] }] }),
    });
    mocks.commitCoachTool.mockImplementation(async (tx, _revision, _zone, _trace, result) => {
      await mocks.persistCoachMutations(null, tx.owner, result.mutations);
      return result;
    });
  }

  it("keeps the committed change and reports an error when saving the chat messages fails", async () => {
    stubGroceryTool();
    const persistence = await import("@/lib/coach/persistence");
    vi.mocked(persistence.saveMessages).mockRejectedValueOnce(new Error("db down"));
    const { POST } = await import("@/app/api/coach/turn/route");
    const text = await (await POST(submit({ name: "add_grocery_item", input: {} }))).text();

    expect(mocks.persistCoachMutations).toHaveBeenCalledTimes(1);
    expect(text).toContain('"type":"mutation"');
    expect(text).toContain("I added Oats");
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain("db down");
  });

  it("refuses the turn before any action when the coach memory write fails", async () => {
    stubGroceryTool();
    const persistence = await import("@/lib/coach/persistence");
    vi.mocked(persistence.persistCoachKnowledge).mockRejectedValueOnce(new Error("db down"));
    const { POST } = await import("@/app/api/coach/turn/route");
    const response = await POST(submit({ name: "add_grocery_item", input: {} }));
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(text).not.toContain("I added Oats");
    expect(mocks.persistCoachMutations).not.toHaveBeenCalled();
  });
});

describe("malformed turn bodies are rejected with 400", () => {
  async function previewPost(snapshot: unknown) {
    mocks.currentUser = null;
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "true");
    const { POST } = await import("@/app/api/coach/turn/route");
    return POST(new Request("https://fuelwell.test/api/coach/turn", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hi" }], snapshot }),
    }));
  }

  it.each([
    ["totals that do not match the meals", (s: ReturnType<typeof makeSnapshot>) => ({ ...s, totals: { ...s.totals, fat: 9999 } })],
    ["meals missing required fields", (s: ReturnType<typeof makeSnapshot>) => ({ ...s, meals: [{}] })],
    ["an oversized grocery list", (s: ReturnType<typeof makeSnapshot>) => ({ ...s, grocery: Array(501).fill(s.grocery[0]) })],
    ["an impossible date", (s: ReturnType<typeof makeSnapshot>) => ({ ...s, date: "2026-02-31" })],
  ])("preview snapshot with %s", async (_label, mutate) => {
    const response = await previewPost(mutate(makeSnapshot()));
    expect(response.status).toBe(400);
  });

  it("more than five attachments", async () => {
    const attachment = { id: "a", name: "n.txt", mediaType: "text/plain", size: 1, kind: "text", text: "x" };
    const { POST } = await import("@/app/api/coach/turn/route");
    const response = await POST(new Request("https://fuelwell.test/api/coach/turn", {
      method: "POST", headers: { "content-type": "application/json", "x-fuelwell-expected-owner": "user-1" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hi", attachments: Array(6).fill(attachment) }] }),
    }));
    expect(response.status).toBe(400);
  });
});
