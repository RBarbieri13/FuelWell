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


const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RAW_KEY = "client-key-with-private-user-data-7731";

function submit(idempotencyKey?: string) {
  return new Request("https://fuelwell.test/api/coach/turn", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-fuelwell-expected-owner": "user-1",
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    },
    body: JSON.stringify({
      conversationId: "conversation-1",
      messages: [{ role: "user", content: "PRIVATE MESSAGE about my oats" }],
      confirmedTool: { name: "add_grocery_item", input: { name: "SECRET OATS" } },
    }),
  });
}

function stubGroceryTool() {
  mocks.getTool.mockReturnValue({
    name: "add_grocery_item", schema: z.object({ name: z.string() }),
    run: async () => ({
      modelResult: { name: "SECRET OATS" }, persisted: true,
      mutations: [{ kind: "set_grocery", items: [] }],
    }),
  });
}

function failCommitOnce() {
  const dbError = Object.assign(new Error("Could not commit this action. Refresh Coach and try again."), { code: "40001" });
  mocks.commitCoachTool.mockRejectedValueOnce(dbError);
}

describe("OPS-03.02 a failed action commit leaves a sanitized server record", () => {
  it("logs trace id, tool and error class, and no input, message or database text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    stubGroceryTool();
    failCommitOnce();
    const { POST } = await import("@/app/api/coach/turn/route");
    const text = await (await POST(submit(RAW_KEY))).text();

    expect(text).toContain("couldn't apply");
    const failures = log.mock.calls.filter(([message]) => message === "coach action commit failed");
    expect(failures).toHaveLength(1);
    const record = failures[0][1] as Record<string, string>;
    expect(record).toEqual({
      traceId: expect.stringMatching(UUID),
      attemptId: expect.stringMatching(UUID),
      tool: "add_grocery_item",
      errorClass: "sqlstate_40001",
    });
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of ["SECRET OATS", "PRIVATE MESSAGE", RAW_KEY, "Could not commit", "user-1"]) {
      expect(logged).not.toContain(secret);
    }
  });

  it("records a failed confirmation commit too", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getTool.mockReturnValue({
      name: "delete_meal", destructive: true, schema: z.object({}),
      confirmationTarget: () => ({ state: "meal-1", label: "Delete lunch?" }),
      run: async () => ({ modelResult: {}, persisted: true, mutations: [{ kind: "remove_meal", mealId: "meal-1" }] }),
    });
    const { commitCoachConfirmation } = await import("@/lib/coach/atomic-confirmation");
    vi.mocked(commitCoachConfirmation).mockRejectedValueOnce(new Error("rpc down with SECRET detail"));
    const { issueCoachConfirmationToken } = await import("@/lib/coach/confirmation");
    const token = issueCoachConfirmationToken({
      sessionId: "session-first", userId: "user-1", conversationId: "conversation-1", toolName: "delete_meal", input: {},
      target: { date: new Date().toISOString().slice(0, 10), state: "meal-1", revision: "revision-1" },
      env: { ANTHROPIC_API_KEY: "test-confirm-secret" },
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const request = new Request("https://fuelwell.test/api/coach/turn", {
      method: "POST",
      headers: { "content-type": "application/json", "x-fuelwell-expected-owner": "user-1" },
      body: JSON.stringify({
        conversationId: "conversation-1", messages: [{ role: "user", content: "yes" }],
        confirmedTool: { name: "delete_meal", input: {}, token },
      }),
    });
    await (await POST(request)).text();
    const record = log.mock.calls.find(([message]) => message === "coach action commit failed")?.[1];
    expect(record).toMatchObject({ tool: "delete_meal", errorClass: "Error" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("SECRET detail");
  });

  async function confirmDelete(options: { mode?: "cancel"; reject: unknown; key?: string }) {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const run = vi.fn(async () => ({ modelResult: {}, persisted: true, mutations: [{ kind: "remove_meal", mealId: "meal-1" }] }));
    mocks.getTool.mockReturnValue({
      name: "delete_meal", destructive: true, schema: z.object({}),
      confirmationTarget: () => ({ state: "meal-1", label: "Delete lunch?" }), run,
    });
    const { commitCoachConfirmation } = await import("@/lib/coach/atomic-confirmation");
    vi.mocked(commitCoachConfirmation).mockRejectedValueOnce(options.reject);
    const { issueCoachConfirmationToken } = await import("@/lib/coach/confirmation");
    const token = issueCoachConfirmationToken({
      sessionId: "session-first", userId: "user-1", conversationId: "conversation-1", toolName: "delete_meal", input: {},
      target: { date: new Date().toISOString().slice(0, 10), state: "meal-1", revision: "revision-1" },
      env: { ANTHROPIC_API_KEY: "test-confirm-secret" },
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const text = await (await POST(new Request("https://fuelwell.test/api/coach/turn", {
      method: "POST",
      headers: {
        "content-type": "application/json", "x-fuelwell-expected-owner": "user-1",
        ...(options.key ? { "idempotency-key": options.key } : {}),
      },
      body: JSON.stringify({
        conversationId: "conversation-1", messages: [{ role: "user", content: "PRIVATE MESSAGE yes" }],
        confirmedTool: { name: "delete_meal", input: {}, token, mode: options.mode },
      }),
    }))).text();
    return { text, failures: log.mock.calls.filter(([message]) => message === "coach action commit failed"), logged: JSON.stringify(log.mock.calls) };
  }

  it("keeps the SQLSTATE of a failed confirmation commit in the record", async () => {
    const reject = Object.assign(new Error("Could not commit this change. Refresh Coach and check the saved data."), { code: "23514" });
    const { failures, logged } = await confirmDelete({ reject, key: RAW_KEY });

    expect(failures).toHaveLength(1);
    expect(failures[0][1]).toEqual({
      traceId: expect.stringMatching(UUID), attemptId: expect.stringMatching(UUID), tool: "delete_meal", errorClass: "sqlstate_23514",
    });
    for (const secret of ["PRIVATE MESSAGE", RAW_KEY, "Could not commit", "user-1"]) expect(logged).not.toContain(secret);
  });

  it.each([
    ["used", "That confirmation was already used."],
    ["stale", "The action changed or expired. Request a fresh card."],
  ] as const)("does not record a card that was %s as a failed commit", async (outcome, message) => {
    const { CoachConfirmationOutcome } = await import("@/lib/coach/action-failure");
    const { text, failures } = await confirmDelete({ reject: new CoachConfirmationOutcome(outcome, message) });

    expect(failures).toEqual([]);
    expect(text).not.toContain("Done.");
    expect(mocks.persistCoachMutations).not.toHaveBeenCalled();
  });

  it("records a failed cancel commit with the action's trace id", async () => {
    const reject = Object.assign(new Error("rpc down with SECRET detail"), { code: "57014" });
    const { text, failures, logged } = await confirmDelete({ mode: "cancel", reject, key: RAW_KEY });

    expect(text).not.toContain("Cancelled");
    expect(failures).toHaveLength(1);
    expect(failures[0][1]).toEqual({
      traceId: expect.stringMatching(UUID), attemptId: expect.stringMatching(UUID), tool: "delete_meal", errorClass: "sqlstate_57014",
    });
    expect(failures[0][1].traceId).not.toBe(failures[0][1].attemptId);
    for (const secret of ["SECRET detail", "PRIVATE MESSAGE", RAW_KEY, "user-1"]) expect(logged).not.toContain(secret);
  });
});

describe("OPS-03.05 retries of one idempotency key share a trace id", () => {
  async function runRetry(firstKey: string | undefined, secondKey: string | undefined) {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    stubGroceryTool();
    mocks.commitCoachTool.mockImplementation(async (tx, _revision, _zone, _trace, result) => {
      await mocks.persistCoachMutations(null, tx.owner, result.mutations);
      return result;
    });
    failCommitOnce();
    const { POST } = await import("@/app/api/coach/turn/route");
    await (await POST(submit(firstKey))).text();
    await (await POST(submit(secondKey))).text();
    const requested = mocks.insertSupabaseAudit.mock.calls
      .map(([row]) => row)
      .filter((row) => row.resultSummary === "mutation-requested");
    const commitTraces = mocks.commitCoachTool.mock.calls.map((call) => call[3] as string);
    const failure = log.mock.calls.find(([message]) => message === "coach action commit failed")?.[1] as { traceId: string };
    return { requested, commitTraces, failure };
  }

  it("carries one trace id on both attempts' audit rows, commit header and failure log", async () => {
    const { requested, commitTraces, failure } = await runRetry(RAW_KEY, RAW_KEY);

    expect(requested).toHaveLength(2);
    const trace = requested[0].correlationId;
    expect(trace).toMatch(UUID);
    expect(requested[1].correlationId).toBe(trace);
    expect(commitTraces).toEqual([trace, trace]);
    expect(failure.traceId).toBe(trace);
    expect(JSON.stringify([requested, commitTraces])).not.toContain(RAW_KEY);
    // The failed attempt saved nothing; the retry saved the change once.
    expect(mocks.persistCoachMutations).toHaveBeenCalledTimes(1);
  });

  it("separates different keys and falls back to a fresh id per request without a key", async () => {
    const different = await runRetry(RAW_KEY, `${RAW_KEY}-other`);
    expect(different.requested[0].correlationId).not.toBe(different.requested[1].correlationId);

    mocks.insertSupabaseAudit.mockReset();
    mocks.commitCoachTool.mockReset();
    mocks.persistCoachMutations.mockReset();
    const none = await runRetry(undefined, undefined);
    expect(none.requested[0].correlationId).toMatch(UUID);
    expect(none.requested[0].correlationId).not.toBe(none.requested[1].correlationId);
  });
});

describe("OPS-03.05 a retry answered from the saved receipt is still traceable", () => {
  it("writes a replay audit row with the same trace id and saves nothing again", async () => {
    stubGroceryTool();
    const transaction = await import("@/lib/coach/tool-transaction");
    mocks.commitCoachTool.mockImplementation(async (tx, _revision, _zone, _trace, result) => {
      await mocks.persistCoachMutations(null, tx.owner, result.mutations);
      return result;
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    await (await POST(submit(RAW_KEY))).text();
    vi.mocked(transaction.loadToolReceipt).mockResolvedValueOnce({
      modelResult: { name: "SECRET OATS" }, persisted: true, mutations: [{ kind: "set_grocery", items: [] }],
    });
    await (await POST(submit(RAW_KEY))).text();

    const rows = mocks.insertSupabaseAudit.mock.calls.map(([row]) => row);
    const requested = rows.find((row) => row.resultSummary === "mutation-requested");
    const replayed = rows.find((row) => row.resultSummary === "receipt-replayed");
    expect(replayed?.correlationId).toBe(requested?.correlationId);
    expect(mocks.persistCoachMutations).toHaveBeenCalledTimes(1);
  });
});

describe("OPS-03.05 an audit failure changes the outcome only when nothing was saved yet", () => {
  const failAuditRow = (summary: string) => mocks.insertSupabaseAudit.mockImplementation((row: { resultSummary: string }) => {
    if (row.resultSummary === summary) throw new Error("audit insert failed for SECRET OATS");
  });

  it("a replay whose audit row fails still reports the saved action and leaves a sanitized record", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    stubGroceryTool();
    const transaction = await import("@/lib/coach/tool-transaction");
    mocks.commitCoachTool.mockImplementation(async (tx, _revision, _zone, _trace, result) => {
      await mocks.persistCoachMutations(null, tx.owner, result.mutations);
      return result;
    });
    const { POST } = await import("@/app/api/coach/turn/route");
    const first = await (await POST(submit(RAW_KEY))).text();
    vi.mocked(transaction.loadToolReceipt).mockResolvedValueOnce({
      modelResult: { name: "SECRET OATS" }, persisted: true, mutations: [{ kind: "set_grocery", items: [] }],
    });
    failAuditRow("receipt-replayed");
    const replay = await (await POST(submit(RAW_KEY))).text();

    expect(first).toContain("Done. I added");
    expect(replay).toContain("Done. I added");
    expect(replay).toContain('"type":"mutation"');
    expect(replay).not.toContain("couldn't apply");
    expect(mocks.persistCoachMutations).toHaveBeenCalledTimes(1);

    const requested = mocks.insertSupabaseAudit.mock.calls.map(([row]) => row).find((row) => row.resultSummary === "mutation-requested");
    expect(log.mock.calls.filter(([message]) => message === "coach action commit failed")).toEqual([]);
    const records = log.mock.calls.filter(([message]) => message === "coach replay audit failed");
    expect(records).toHaveLength(1);
    expect(records[0][1]).toEqual({
      traceId: requested.correlationId,
      attemptId: expect.stringMatching(UUID),
      tool: "add_grocery_item",
      errorClass: "Error",
    });
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of ["SECRET OATS", "PRIVATE MESSAGE", RAW_KEY, "audit insert failed", "user-1"]) {
      expect(logged).not.toContain(secret);
    }
  });

  it("a first commit whose audit row fails saves nothing and reports the failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    stubGroceryTool();
    failAuditRow("mutation-requested");
    const { POST } = await import("@/app/api/coach/turn/route");
    const text = await (await POST(submit(RAW_KEY))).text();

    const records = log.mock.calls.filter(([message]) => message === "coach action audit failed");
    expect(records).toHaveLength(1);
    expect(records[0][1]).toEqual({
      traceId: expect.stringMatching(UUID), attemptId: expect.stringMatching(UUID), tool: "add_grocery_item", errorClass: "Error",
    });
    expect(records[0][1].traceId).not.toBe(records[0][1].attemptId);
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of ["SECRET OATS", "PRIVATE MESSAGE", RAW_KEY, "audit insert failed", "user-1"]) {
      expect(logged).not.toContain(secret);
    }

    expect(text).toContain("couldn't apply");
    expect(text).not.toContain("Done. I added");
    expect(text).not.toContain('"type":"mutation"');
    expect(mocks.commitCoachTool).not.toHaveBeenCalled();
    expect(mocks.persistCoachMutations).not.toHaveBeenCalled();
  });
});
