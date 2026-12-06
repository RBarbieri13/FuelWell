import { beforeEach, describe, expect, it, vi } from "vitest";

type Filter = [string, string, unknown];
const calls: Array<{ table: string; filters: Filter[] }> = [];
const tables: Record<string, Array<Record<string, unknown>>> = {};

function query(table: string) {
  const filters: Filter[] = [];
  calls.push({ table, filters });
  const rows = () => (tables[table] ?? []).filter((row) => filters.every(([op, key, value]) =>
    op === "eq" ? row[key] === value : op === "in" ? (value as unknown[]).includes(row[key]) : true));
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: (key: string, value: unknown) => { filters.push(["eq", key, value]); return chain; },
    in: (key: string, value: unknown[]) => { filters.push(["in", key, value]); return chain; },
    order: () => chain,
    limit: () => chain,
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    then: (resolve: (value: unknown) => void) => resolve({ data: rows(), error: null }),
  };
  return chain;
}

vi.mock("@/lib/api-identity", () => ({
  identityUnavailable: () => Response.json({ error: "unavailable" }, { status: 503 }),
  readApiIdentity: vi.fn(async () => ({ status: "authenticated", user: { id: "user-1" }, supabase: { from: query } })),
}));

beforeEach(() => {
  calls.length = 0;
  tables.coach_conversations = [
    { id: "11111111-1111-1111-1111-111111111111", user_id: "user-1", started_at: "2026-12-05T10:00:00Z", archived_at: null },
    { id: "22222222-2222-2222-2222-222222222222", user_id: "user-1", started_at: "2026-12-03T10:00:00Z", archived_at: "2026-12-04T00:00:00Z" },
    { id: "33333333-3333-3333-3333-333333333333", user_id: "user-2", started_at: "2026-12-04T10:00:00Z", archived_at: null },
  ];
  tables.coach_messages = [
    { conversation_id: "22222222-2222-2222-2222-222222222222", role: "user", content_jsonb: { text: "Plan an upper push base" }, created_at: "1" },
    { conversation_id: "33333333-3333-3333-3333-333333333333", role: "user", content_jsonb: { text: "someone else" }, created_at: "1" },
  ];
});

async function get(search: string) {
  const { GET } = await import("@/app/api/coach/history/route");
  const response = await GET(new Request(`https://fuelwell.test/api/coach/history${search}`));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

describe("COA-03 past chats", () => {
  it("lists only the signed-in user's chats, titled by their first message", async () => {
    const { body } = await get("?conversations=1");
    expect(body.conversations).toEqual([
      { id: "11111111-1111-1111-1111-111111111111", startedAt: "2026-12-05T10:00:00Z", title: "", active: true },
      { id: "22222222-2222-2222-2222-222222222222", startedAt: "2026-12-03T10:00:00Z", title: "Plan an upper push base", active: false },
    ]);
    expect(calls[0].filters).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("opens a past chat only when the user owns it", async () => {
    expect((await get("?conversation=33333333-3333-3333-3333-333333333333")).status).toBe(404);
    const own = await get("?conversation=22222222-2222-2222-2222-222222222222");
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ readOnly: true, messages: [{ role: "user", content: "Plan an upper push base" }] });
    expect((await get("?conversation=not-a-uuid")).status).toBe(404);
  });
});
