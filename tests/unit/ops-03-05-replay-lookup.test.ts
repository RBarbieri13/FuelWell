import { beforeEach, describe, expect, it, vi } from "vitest";

type Filter = [string, string, unknown];
type Query = { table: string; select?: string; filters: Filter[]; inserted?: Record<string, unknown> };

const db = vi.hoisted(() => ({
  queries: [] as Array<{ table: string; select?: string; filters: Array<[string, string, unknown]>; inserted?: Record<string, unknown> }>,
  answer: (() => ({ data: null, error: null })) as (query: { table: string; select?: string; inserted?: Record<string, unknown> }) => { data: unknown; error: unknown },
  rpc: vi.fn(),
}));

vi.mock("@/lib/coach/service-client", () => ({
  createCoachServiceClient: () => ({
    rpc: db.rpc,
    from: (table: string) => {
      const query: Query = { table, filters: [] };
      db.queries.push(query);
      const builder: Record<string, unknown> = {
        select: (columns: string) => { query.select = columns; return builder; },
        insert: (row: Record<string, unknown>) => { query.inserted = row; return Promise.resolve(db.answer(query)); },
        maybeSingle: () => Promise.resolve(db.answer(query)),
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(db.answer(query)).then(resolve),
      };
      for (const filter of ["eq", "in", "gt", "limit"]) {
        builder[filter] = (column: string, value: unknown) => { query.filters.push([filter, column, value]); return builder; };
      }
      return builder;
    },
  }),
}));

const ACTION = {
  userId: "user-1", conversationId: "conversation-1", toolName: "delete_meal", nonceHash: "nonce-hash-1",
  correlationId: "trace-1", expiresAt: Date.now() + 60_000, day: "2026-12-03", revision: "revision-2",
};
const CONSUMED = "2026-12-03T10:15:00.123456+00:00";

beforeEach(() => {
  db.queries.length = 0;
  db.rpc.mockReset().mockResolvedValue({ error: null });
});

describe("OPS-03.05 a used card is matched to the audit row of its first use", () => {
  async function check(auditRows: Array<{ result_summary: string }> | null, used = true) {
    db.answer = (query) => query.table === "coach_confirmation_uses"
      ? { data: used ? { consumed_at: CONSUMED } : null, error: null }
      : { data: auditRows, error: null };
    const { checkCoachConfirmationUnused } = await import("@/lib/coach/atomic-confirmation");
    const { confirmationFirstUse, confirmationOutcome } = await import("@/lib/coach/action-failure");
    try {
      await checkCoachConfirmationUnused(ACTION);
      return { outcome: null };
    } catch (error) {
      return { outcome: confirmationOutcome(error), firstUse: confirmationFirstUse(error) };
    }
  }

  it("an unused card passes and the audit table is not read", async () => {
    expect(await check(null, false)).toEqual({ outcome: null });
    expect(db.queries.map((query) => query.table)).toEqual(["coach_confirmation_uses"]);
  });

  it.each([
    [[{ result_summary: "mutation-saved" }], "saved"],
    [[{ result_summary: "cancelled-confirmation" }], "cancelled"],
    [[], undefined],
    [[{ result_summary: "mutation-saved" }, { result_summary: "mutation-saved" }], undefined],
    [null, undefined],
  ] as const)("audit rows %j give first use %s", async (rows, firstUse) => {
    expect(await check(rows as Array<{ result_summary: string }> | null)).toEqual({ outcome: "used", firstUse });
  });

  it("reads only this owner's row for this tool at the moment the card was used", async () => {
    await check([{ result_summary: "mutation-saved" }]);
    const [uses, audit] = db.queries;
    expect(uses.filters).toEqual([["eq", "user_id", "user-1"], ["eq", "nonce_hash", "nonce-hash-1"]]);
    expect(audit).toMatchObject({ table: "coach_audit", select: "result_summary" });
    expect(audit.filters).toEqual([
      ["eq", "user_id", "user-1"], ["eq", "tool", "delete_meal"], ["eq", "ts", CONSUMED],
      ["in", "result_summary", ["mutation-saved", "cancelled-confirmation"]], ["limit", 2, undefined],
    ]);
  });
});

describe("OPS-03.05 a replay row names its request and is written at most once a minute", () => {
  const REQUEST = "5b0f6f0e-6f0a-4d6c-8c3e-0f6d3c1f2a11";
  const row = { userId: "user-1", tool: "log_meal", args: { source: "confirmed-tool" }, resultSummary: "receipt-replayed", correlationId: "trace-1" };

  async function write(extra: Record<string, unknown>, recent: Array<{ id: string }>) {
    db.answer = (query) => query.inserted ? { data: null, error: null } : { data: recent, error: null };
    const { insertSupabaseAudit } = await import("@/lib/coach/persistence");
    await insertSupabaseAudit({} as never, { ...row, ...extra });
    return db.queries.filter((query) => query.inserted).map((query) => query.inserted);
  }

  it("writes the request id into the row when no replay of it was recorded in the last minute", async () => {
    const started = Date.now();
    const inserted = await write({ replayOf: REQUEST }, []);

    expect(inserted).toEqual([{
      user_id: "user-1", correlation_id: "trace-1", tool: "log_meal", result_summary: "receipt-replayed",
      args_jsonb: { source: "confirmed-tool", request_id: REQUEST },
    }]);
    const lookup = db.queries[0];
    expect(lookup.select).toBe("id");
    expect(lookup.filters.slice(0, 4)).toEqual([
      ["eq", "user_id", "user-1"], ["eq", "tool", "log_meal"], ["eq", "result_summary", "receipt-replayed"],
      ["eq", "args_jsonb->>request_id", REQUEST],
    ]);
    const since = Date.parse(String(lookup.filters[4][2]));
    expect(lookup.filters[4].slice(0, 2)).toEqual(["gt", "ts"]);
    expect(started - since).toBeGreaterThanOrEqual(59_000);
    expect(started - since).toBeLessThanOrEqual(61_000);
  });

  it("writes nothing when a replay of the same request is already recorded in the last minute", async () => {
    expect(await write({ replayOf: REQUEST }, [{ id: "existing" }])).toEqual([]);
  });

  it("a first-time row is written as before, with no lookup and no request id", async () => {
    const inserted = await write({ resultSummary: "mutation-requested" }, [{ id: "existing" }]);

    expect(inserted).toEqual([{
      user_id: "user-1", correlation_id: "trace-1", tool: "log_meal", result_summary: "mutation-requested",
      args_jsonb: { source: "confirmed-tool" },
    }]);
    expect(db.queries).toHaveLength(1);
  });

  it("a provider incident goes to the outbox with the trace id and the attempt id", async () => {
    const { insertSupabaseAudit } = await import("@/lib/coach/persistence");
    const incident = { provider: "anthropic", failureClass: "timeout", attemptId: REQUEST };
    await insertSupabaseAudit({} as never, { userId: "user-1", tool: "provider_incident", args: incident, resultSummary: "provider_error:timeout", correlationId: "trace-1" });

    expect(db.rpc).toHaveBeenCalledWith("queue_coach_incident", { p_owner: "user-1", p_trace: "trace-1", p_incident: incident });
    expect(db.queries).toEqual([]);
  });
});
