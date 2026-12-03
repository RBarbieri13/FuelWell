import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachSseEvent } from "@/lib/coach/types";
import { makeSnapshot } from "./helpers";

const mocks = vi.hoisted(() => ({
  providerStream: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  readRevision: vi.fn(),
  snapshot: vi.fn(),
  checkUnused: vi.fn(),
  commitConfirmation: vi.fn(),
  receipt: vi.fn(),
  commitTool: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class AnthropicMock {
    messages = { stream: mocks.providerStream };
  },
}));

vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: mocks.rpc }) }));

vi.mock("@/lib/coach/tool-transaction", async (original) => ({
  ...await original<typeof import("@/lib/coach/tool-transaction")>(),
  loadToolReceipt: mocks.receipt,
  commitCoachTool: mocks.commitTool,
}));

vi.mock("@/lib/coach/server-snapshot", () => ({ loadCoachDaySnapshot: mocks.snapshot }));

vi.mock("@/lib/coach/atomic-confirmation", () => ({
  readCoachActionRevision: mocks.readRevision,
  readCoachUndo: vi.fn(async () => null),
  checkCoachConfirmationUnused: mocks.checkUnused,
  commitCoachConfirmation: mocks.commitConfirmation,
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ host: "fuelwell.test" })),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

vi.mock("@/lib/coach/persistence", () => ({
  ensureConversation: vi.fn(async () => "conversation-1"),
  loadRecentMessages: vi.fn(async () => ({ messages: [] })),
  insertSupabaseAudit: vi.fn(async (_supabase: unknown, row: unknown) => mocks.audit(row)),
  loadCoachKnowledge: vi.fn(async () => null),
  persistCoachKnowledge: vi.fn(async () => undefined),
  saveCoachUploadedArtifacts: vi.fn(async () => undefined),
  saveMessages: vi.fn(async () => undefined),
}));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RAW_KEY = "client-key-with-private-user-data-7731";
const DELETE_LUNCH = { meal_id: "sample-lunch" };

type AuditRow = { tool: string; resultSummary: string; correlationId: string; args: Record<string, unknown>; replayOf?: string };
const auditRows = () => mocks.audit.mock.calls.map(([row]) => row as AuditRow);

async function usedOutcome(firstUse?: "saved" | "cancelled") {
  const { CoachConfirmationOutcome } = await import("@/lib/coach/action-failure");
  return new CoachConfirmationOutcome("used", "That confirmation was already used.", firstUse);
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.readRevision.mockResolvedValue("revision-1");
  mocks.snapshot.mockImplementation(async () => makeSnapshot());
  mocks.checkUnused.mockResolvedValue(undefined);
  mocks.commitConfirmation.mockResolvedValue(undefined);
  mocks.receipt.mockResolvedValue(null);
  mocks.commitTool.mockImplementation(async (_tx: unknown, _revision: unknown, _zone: unknown, _trace: unknown, result: unknown) => result);
  mocks.audit.mockResolvedValue(undefined);
  mocks.createClient.mockResolvedValue({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: { id: "user-1" } } })),
      getClaims: vi.fn(async () => ({ data: { claims: { sub: "user-1", session_id: "session-1" } }, error: null })),
    },
  });
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "coach_settle_usage" ? 0 : "reserved" }));
  process.env.ANTHROPIC_API_KEY = "configured-for-test";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fuelwell.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function post(body: Record<string, unknown>, key: string | undefined = RAW_KEY) {
  const { POST } = await import("@/app/api/coach/turn/route");
  const response = await POST(new Request("https://fuelwell.test/api/coach/turn", {
    method: "POST",
    headers: {
      "content-type": "application/json", "x-fuelwell-expected-owner": "user-1",
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify({ conversationId: "conversation-1", ...body }),
  }));
  const events = (await response.text()).split("\n\n").filter(Boolean)
    .map((frame) => JSON.parse(frame.slice("data: ".length)) as CoachSseEvent);
  const text = events.filter((event) => event.type === "text_delta").map((event) => event.type === "text_delta" ? event.text : "").join("");
  const mutations = events.flatMap((event) => event.type === "mutation" ? event.mutations : []);
  return { events, text, mutations };
}

describe("OPS-03.05 a retry of a confirmed card is traced and answered with what the first use did", () => {
  // The stored snapshot carries a fixed loggedAt, so one snapshot serves the issue and the tap.
  const fixedDay = makeSnapshot();
  async function confirmThenRetry(firstUse: "saved" | "cancelled" | undefined) {
    const { issueCoachConfirmationToken } = await import("@/lib/coach/confirmation");
    mocks.snapshot.mockImplementation(async () => structuredClone(fixedDay));
    const token = issueCoachConfirmationToken({
      sessionId: "session-1", userId: "user-1", conversationId: "conversation-1", toolName: "delete_meal", input: DELETE_LUNCH,
      target: { date: fixedDay.date, state: fixedDay.meals.find((meal) => meal.id === "sample-lunch"), revision: "revision-1" },
    });
    const tap = { messages: [{ role: "user", content: "PRIVATE MESSAGE yes" }], confirmedTool: { name: "delete_meal", input: DELETE_LUNCH, token } };
    const first = await post(tap);

    // After the first request the meal is gone and every write has moved the revision on.
    const afterDelete = structuredClone(fixedDay);
    afterDelete.meals = afterDelete.meals.filter((meal) => meal.id !== "sample-lunch");
    mocks.snapshot.mockImplementation(async () => structuredClone(afterDelete));
    mocks.readRevision.mockResolvedValue("revision-2");
    mocks.checkUnused.mockRejectedValue(await usedOutcome(firstUse));
    const retry = await post(tap);
    return { first, retry };
  }

  it("the first use saved: the retry says so, reloads the page and writes one trace row", async () => {
    const { first, retry } = await confirmThenRetry("saved");

    expect(first.text).toBe("Done. I deleted Chicken rice bowl from today's log.");
    expect(mocks.commitConfirmation).toHaveBeenCalledTimes(1);
    const firstTrace = mocks.commitConfirmation.mock.calls[0][0].correlationId as string;

    expect(retry.text).toBe("That change was already applied, so nothing was changed again.");
    expect(retry.mutations.map((mutation) => mutation.kind)).toEqual(["remove_meal"]);
    expect(retry.events.map((event) => event.type)).toContain("turn_done");
    // Nothing is applied twice.
    expect(mocks.commitConfirmation).toHaveBeenCalledTimes(1);

    const replayed = auditRows().filter((row) => row.resultSummary === "confirmation-replayed");
    expect(replayed).toHaveLength(1);
    expect(replayed[0]).toEqual({
      userId: "user-1", tool: "delete_meal", resultSummary: "confirmation-replayed", correlationId: firstTrace,
      args: { first_use: "saved" }, replayOf: expect.stringMatching(UUID),
    });
    expect(firstTrace).toMatch(UUID);
    expect(auditRows().some((row) => row.resultSummary === "rejected-confirmed-tool")).toBe(false);
    expect(JSON.stringify(auditRows())).not.toMatch(/PRIVATE MESSAGE|client-key/);
  });

  it("the first use cancelled the card: the retry says nothing was changed and reloads nothing", async () => {
    const { retry } = await confirmThenRetry("cancelled");

    expect(retry.text).toBe("That confirmation was already used: the card was cancelled, so nothing was changed. Ask again for a fresh card.");
    expect(retry.mutations).toEqual([]);
    expect(auditRows().filter((row) => row.resultSummary === "confirmation-replayed").map((row) => row.args)).toEqual([{ first_use: "cancelled" }]);
  });

  it("the first use cannot be read back: a fixed sentence, still traced, never a claim that it was applied", async () => {
    const { retry } = await confirmThenRetry(undefined);

    expect(retry.text).toBe("That confirmation was already used. Nothing was changed again.");
    expect(retry.mutations).toEqual([]);
    expect(auditRows().filter((row) => row.resultSummary === "confirmation-replayed").map((row) => row.args)).toEqual([{ first_use: "unknown" }]);
    // The check already answered, so it is not asked a second time.
    expect(mocks.checkUnused).toHaveBeenCalledTimes(2);
  });

  it("two requests for one card that race: the loser reads back what the winner did", async () => {
    mocks.snapshot.mockImplementation(async () => structuredClone(fixedDay));
    const { issueCoachConfirmationToken } = await import("@/lib/coach/confirmation");
    const token = issueCoachConfirmationToken({
      sessionId: "session-1", userId: "user-1", conversationId: "conversation-1", toolName: "delete_meal", input: DELETE_LUNCH,
      target: { date: fixedDay.date, state: fixedDay.meals.find((meal) => meal.id === "sample-lunch"), revision: "revision-1" },
    });
    mocks.commitConfirmation.mockRejectedValueOnce(await usedOutcome());
    mocks.checkUnused.mockResolvedValueOnce(undefined).mockRejectedValueOnce(await usedOutcome("saved"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const turn = await post({ messages: [{ role: "user", content: "yes" }], confirmedTool: { name: "delete_meal", input: DELETE_LUNCH, token } });

    expect(turn.text).toBe("That change was already applied, so nothing was changed again.");
    expect(turn.mutations.map((mutation) => mutation.kind)).toEqual(["remove_meal"]);
    expect(auditRows().filter((row) => row.resultSummary === "confirmation-replayed")).toHaveLength(1);
    expect(log).not.toHaveBeenCalled();
  });

  it("a trace row that cannot be written is logged and the answer stands", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.audit.mockImplementation(async (row: AuditRow) => {
      if (row.resultSummary === "confirmation-replayed") throw Object.assign(new Error("audit down for user-1"), { code: "57014" });
    });
    const { retry } = await confirmThenRetry("saved");

    expect(retry.text).toBe("That change was already applied, so nothing was changed again.");
    expect(retry.events.map((event) => event.type)).not.toContain("error");
    const failures = log.mock.calls.filter(([message]) => message === "coach replay audit failed");
    expect(failures).toHaveLength(1);
    expect(failures[0][1]).toEqual({
      traceId: mocks.commitConfirmation.mock.calls[0][0].correlationId, attemptId: expect.stringMatching(UUID),
      tool: "delete_meal", errorClass: "sqlstate_57014",
    });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/audit down|user-1|PRIVATE MESSAGE|client-key/);
  });

  it("a forged or foreign token is still refused before any lookup", async () => {
    mocks.snapshot.mockImplementation(async () => structuredClone(fixedDay));
    const { issueCoachConfirmationToken } = await import("@/lib/coach/confirmation");
    const foreign = issueCoachConfirmationToken({
      sessionId: "session-1", userId: "user-2", conversationId: "conversation-1", toolName: "delete_meal", input: DELETE_LUNCH,
      target: { date: fixedDay.date, state: fixedDay.meals.find((meal) => meal.id === "sample-lunch"), revision: "revision-1" },
    });
    mocks.checkUnused.mockRejectedValue(await usedOutcome("saved"));

    const turn = await post({ messages: [{ role: "user", content: "yes" }], confirmedTool: { name: "delete_meal", input: DELETE_LUNCH, token: foreign } });

    expect(turn.text).toBe("I couldn't verify that confirmation. Ask me to do it again for a fresh card.");
    expect(mocks.checkUnused).not.toHaveBeenCalled();
    expect(turn.mutations).toEqual([]);
    expect(auditRows().map((row) => [row.resultSummary, row.args])).toEqual([["rejected-confirmed-tool", { reason: "wrong_user" }]]);
  });
});

describe("OPS-03.05 the app-written receipt replay row names its request", () => {
  it("carries the request id, the same one on every retry of the request", async () => {
    mocks.receipt.mockResolvedValue({ persisted: true, modelResult: { name: "Oats" }, mutations: [{ kind: "set_grocery", items: [] }] });
    const tap = { messages: [{ role: "user", content: "add oats" }], confirmedTool: { name: "add_grocery_item", input: { name: "Oats" } } };

    await post(tap);
    await post(tap);
    const other = await post(tap, "another-request-key");

    const rows = auditRows().filter((row) => row.resultSummary === "receipt-replayed");
    expect(rows).toHaveLength(3);
    expect(rows[0].replayOf).toMatch(UUID);
    expect(rows[1].replayOf).toBe(rows[0].replayOf);
    expect(rows[2].replayOf).not.toBe(rows[0].replayOf);
    expect(rows[0].replayOf).not.toContain(RAW_KEY);
    expect(other.text).toContain("Done.");
    expect(mocks.commitTool).not.toHaveBeenCalled();
  });
});

describe("OPS-03.05 a provider incident is filed under the action's trace and keeps its attempt", () => {
  it("uses the trace id of the action and puts the attempt id in the row", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.providerStream.mockImplementation(() => { throw Object.assign(new Error("overloaded"), { status: 529 }); });
    const ask = { messages: [{ role: "user", content: "What should I eat tonight?" }] };

    await post(ask);
    await post(ask);
    mocks.receipt.mockResolvedValue({ persisted: true, modelResult: { name: "Oats" }, mutations: [{ kind: "set_grocery", items: [] }] });
    await post({ messages: [{ role: "user", content: "add oats" }], confirmedTool: { name: "add_grocery_item", input: { name: "Oats" } } });

    const incidents = auditRows().filter((row) => row.tool === "provider_incident");
    expect(incidents).toHaveLength(2);
    const action = auditRows().find((row) => row.resultSummary === "receipt-replayed")!;
    for (const incident of incidents) {
      expect(incident.correlationId).toBe(action.correlationId);
      expect(incident.args.attemptId).toMatch(UUID);
      expect(incident.args.attemptId).not.toBe(incident.correlationId);
      expect(incident.args).toMatchObject({ operation: "coach_turn", failureClass: expect.any(String) });
    }
    // One trace for the action, one attempt id for each request.
    expect(incidents[0].args.attemptId).not.toBe(incidents[1].args.attemptId);
  });
});
