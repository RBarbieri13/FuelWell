import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  loadCoachKnowledge,
  loadRecentMessages,
  mergeProfilePreferences,
  persistCoachKnowledge,
  saveMessages,
} from "@/lib/coach/persistence";
import { actionId } from "@/lib/coach/action-id";
import { buildCoachKnowledgeBase } from "@/lib/coach/knowledge";
import { makeSnapshot } from "./helpers";

/**
 * Minimal chainable Supabase stub: every query-builder method returns the
 * chain; awaiting it (or calling maybeSingle/single) resolves the queued
 * response for that table+operation.
 */
type Resp = { data: unknown; error: { message: string } | null };

function makeSupabase(responses: Record<string, Resp[]>, calls: Array<{ table: string; op: string; args: unknown }>) {
  function chain(table: string) {
    let op = "select";
    const next = () => {
      const queue = responses[`${table}.${op}`] ?? responses[table] ?? [];
      return queue.shift() ?? { data: null, error: null };
    };
    const c: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is", "lt", "order", "limit", "insert", "update", "upsert"]) {
      c[m] = (...args: unknown[]) => {
        if (m === "insert" || m === "update" || m === "upsert" || m === "select") op = m === "select" ? op : m;
        calls.push({ table, op: m, args });
        return c;
      };
    }
    c.maybeSingle = () => Promise.resolve(next());
    c.single = () => Promise.resolve(next());
    c.then = (resolve: (r: Resp) => unknown) => Promise.resolve(next()).then(resolve);
    return c;
  }
  return {
    from: (table: string) => chain(table),
    rpc: async (name: string, args: unknown) => {
      calls.push({ table: "rpc", op: name, args });
      return responses[`rpc.${name}`]?.shift() ?? { data: null, error: null };
    },
  } as unknown as SupabaseClient;
}

const service = vi.hoisted(() => vi.fn());
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: service }));

describe("mergeProfilePreferences", () => {
  it("uses the atomic current-user preference merge RPC", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase(
      {
        "rpc.merge_own_profile_preferences": [
          { data: { likes: ["a"], diets: ["vegan"], allergies: ["peanuts"] }, error: null },
        ],
      },
      calls
    );

    await mergeProfilePreferences(supabase, "user-1", { diets: ["vegan"], allergies: ["peanuts"] });

    expect(calls).toContainEqual({
      table: "rpc",
      op: "merge_own_profile_preferences",
      args: { patch: { diets: ["vegan"], allergies: ["peanuts"] } },
    });
    expect(calls.some((call) => call.table === "profiles")).toBe(false);
  });

  it("throws when the authoritative atomic merge fails", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase(
      { "rpc.merge_own_profile_preferences": [{ data: null, error: { message: "nope" } }] },
      calls
    );
    await expect(mergeProfilePreferences(supabase, "user-1", { likes: [] }))
      .rejects.toThrow("nope");
  });
});

describe("coach knowledge persistence", () => {
  it("loads only the requested user's knowledge row", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const knowledge = buildCoachKnowledgeBase("user-1", makeSnapshot());
    const supabase = makeSupabase(
      {
        "coach_knowledge_bases.select": [{ data: { knowledge_jsonb: knowledge }, error: null }],
      },
      calls,
    );

    const out = await loadCoachKnowledge(supabase, "user-1");
    expect(out?.userId).toBe("user-1");
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: "coach_knowledge_bases", op: "eq", args: ["user_id", "user-1"] }),
        expect.objectContaining({ table: "coach_knowledge_bases", op: "eq", args: ["source_version", 1] }),
      ]),
    );
  });

  it("upserts knowledge with user_id as the conflict boundary", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const knowledge = buildCoachKnowledgeBase("user-2", makeSnapshot());
    const supabase = makeSupabase(
      { "coach_knowledge_bases.upsert": [{ data: null, error: null }] },
      calls,
    );

    service.mockReturnValue(supabase);
    await persistCoachKnowledge(knowledge);

    const upsert = calls.find((call) => call.op === "upsert");
    expect(upsert).toBeDefined();
    expect((upsert!.args as unknown[])[0]).toMatchObject({
      user_id: "user-2",
      knowledge_jsonb: expect.objectContaining({ userId: "user-2" }),
    });
    expect((upsert!.args as unknown[])[1]).toEqual({ onConflict: "user_id" });
  });

  it("bootstraps missing knowledge from the signed-in user's profile", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase(
      {
        "coach_knowledge_bases.select": [{ data: null, error: null }],
        "profiles.select": [
          {
            data: {
              display_name: "Maya",
              goal: "lose",
              activity_level: "moderate",
              dietary_preference: "high_protein",
              weight_kg: 72,
              height_cm: 168,
              allergies: ["Shellfish"],
              meals_per_day: 3,
              experience_level: "intermediate",
              preferences_jsonb: {
                units: "imperial",
                likes: ["salmon"],
                dislikes: ["mushrooms"],
                onboarding: {
                  preferredWorkoutTypes: ["strength"],
                  workoutLocation: "gym_home",
                  coachStyle: "direct_supportive",
                },
              },
            },
            error: null,
          },
        ],
        "coach_knowledge_bases.upsert": [{ data: null, error: null }],
      },
      calls,
    );

    const knowledge = await loadCoachKnowledge(supabase, "user-login");
    expect(calls).toContainEqual(expect.objectContaining({ table: "profiles", op: "eq", args: ["id", "user-login"] }));
    expect(knowledge).toMatchObject({
      userId: "user-login",
      profileFacts: expect.arrayContaining(["User name is Maya.", "Primary goal is lose."]),
      preferenceFacts: expect.arrayContaining(["Allergies: Shellfish."]),
    });
  });

  it("does not rewrite an existing knowledge base during login bootstrap", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const knowledge = buildCoachKnowledgeBase("user-existing", makeSnapshot());
    const supabase = makeSupabase(
      {
        "coach_knowledge_bases.select": [{ data: { knowledge_jsonb: knowledge }, error: null }],
      },
      calls,
    );

    await loadCoachKnowledge(supabase, "user-existing");

    expect(calls.some((call) => call.table === "profiles")).toBe(false);
    expect(calls.some((call) => call.op === "upsert")).toBe(false);
  });
});

describe("loadRecentMessages", () => {
  it("returns empty when the user has no unarchived conversation", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase({}, calls);
    const out = await loadRecentMessages(supabase, "user-1");
    expect(out).toEqual({ conversationId: null, messages: [], hasMore: false, nextBefore: null });
  });

  it("returns the latest conversation's messages oldest-first", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase(
      {
        "coach_conversations.select": [{ data: { id: "conv-1" }, error: null }],
        "coach_messages.select": [
          {
            // Query orders newest-first; loader must reverse.
            data: [
              { role: "assistant", content_jsonb: { text: "hi back" }, artifacts_jsonb: [] },
              { role: "user", content_jsonb: { text: "hi" }, artifacts_jsonb: [] },
            ],
            error: null,
          },
        ],
      },
      calls
    );

    const out = await loadRecentMessages(supabase, "user-1");
    expect(out.conversationId).toBe("conv-1");
    expect(out.messages.map((m) => m.content)).toEqual(["hi", "hi back"]);
    expect(out.hasMore).toBe(false);
    expect(out.nextBefore).toBeNull();
  });

  it("caps the page at limit and reports hasMore with the oldest row as cursor", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase(
      {
        "coach_conversations.select": [{ data: { id: "conv-1" }, error: null }],
        "coach_messages.select": [
          {
            // limit+1 rows returned (newest-first) => one more page exists.
            data: [
              { role: "assistant", content_jsonb: { text: "third" }, artifacts_jsonb: [], created_at: "2026-07-22T10:03:00Z" },
              { role: "user", content_jsonb: { text: "second" }, artifacts_jsonb: [], created_at: "2026-07-22T10:02:00Z" },
              { role: "assistant", content_jsonb: { text: "first" }, artifacts_jsonb: [], created_at: "2026-07-22T10:01:00Z" },
            ],
            error: null,
          },
        ],
      },
      calls
    );

    const out = await loadRecentMessages(supabase, "user-1", { limit: 2 });
    expect(out.messages.map((m) => m.content)).toEqual(["second", "third"]);
    expect(out.hasMore).toBe(true);
    expect(out.nextBefore).toBe("2026-07-22T10:02:00Z");
    // limit+1 requested so hasMore is observed, not guessed.
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: "coach_messages", op: "limit", args: [3] }),
      ])
    );
  });

  it("filters to rows older than the before cursor", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase(
      {
        "coach_conversations.select": [{ data: { id: "conv-1" }, error: null }],
        "coach_messages.select": [
          {
            data: [
              { role: "user", content_jsonb: { text: "older" }, artifacts_jsonb: [], created_at: "2026-07-22T09:00:00Z" },
            ],
            error: null,
          },
        ],
      },
      calls
    );

    const out = await loadRecentMessages(supabase, "user-1", { before: "2026-07-22T10:00:00Z" });
    expect(out.messages.map((m) => m.content)).toEqual(["older"]);
    expect(out.hasMore).toBe(false);
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: "coach_messages",
          op: "lt",
          args: ["created_at", "2026-07-22T10:00:00Z"],
        }),
      ])
    );
  });
});

// The photo review hold reads these facts back on later turns; nothing else stores them.
describe("the image and photo facts on a Coach message row", () => {
  it("saveMessages writes image into content_jsonb under the row's own id", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    await saveMessages(makeSupabase({}, calls), "conv-1", [
      { role: "user", content: "what is on this plate?", image: true },
      { role: "assistant", content: "Chicken and rice." },
    ], "turn-1");
    await saveMessages(makeSupabase({}, calls), "conv-1", [{ role: "assistant", content: "About 650 calories.", photo: "photo-row" }], "turn-3");
    await saveMessages(makeSupabase({}, calls), "conv-1", [{ role: "user", content: "Yes" }], "turn-2");

    const rows = calls.filter((call) => call.op === "upsert").flatMap((call) => (call.args as [Array<Record<string, unknown>>])[0]);
    expect(rows.map(({ id, content_jsonb }) => ({ id, content_jsonb }))).toEqual([
      { id: actionId("conv-1", "turn-1", "user"), content_jsonb: { text: "what is on this plate?", image: true } },
      { id: actionId("conv-1", "turn-1", "assistant"), content_jsonb: { text: "Chicken and rice." } },
      { id: actionId("conv-1", "turn-3", "assistant"), content_jsonb: { text: "About 650 calories.", photo: "photo-row" } },
      { id: actionId("conv-1", "turn-2", "user"), content_jsonb: { text: "Yes" } },
    ]);
  });

  it("loadRecentMessages reads id and image back, and no image for a row without it", async () => {
    const calls: Array<{ table: string; op: string; args: unknown }> = [];
    const supabase = makeSupabase({
      "coach_conversations.select": [{ data: { id: "conv-1" }, error: null }],
      "coach_messages.select": [{
        data: [
          { id: "row-4", role: "assistant", content_jsonb: { text: "About 650 calories.", photo: "row-1" }, artifacts_jsonb: [] },
          { id: "row-3", role: "user", content_jsonb: { text: "Yes", photo: 7 }, artifacts_jsonb: [] },
          { id: "row-2", role: "assistant", content_jsonb: { text: "Chicken and rice.", image: "true" }, artifacts_jsonb: [] },
          { id: "row-1", role: "user", content_jsonb: { text: "what is on this plate?", image: true }, artifacts_jsonb: [] },
        ],
        error: null,
      }],
    }, calls);

    const out = await loadRecentMessages(supabase, "user-1");
    expect(out.messages).toEqual([
      { id: "row-1", role: "user", content: "what is on this plate?", artifacts: [], image: true },
      { id: "row-2", role: "assistant", content: "Chicken and rice.", artifacts: [] },
      { id: "row-3", role: "user", content: "Yes", artifacts: [] },
      { id: "row-4", role: "assistant", content: "About 650 calories.", artifacts: [], photo: "row-1" },
    ]);
    expect(calls).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: "coach_messages", op: "select", args: ["id, role, content_jsonb, artifacts_jsonb, created_at"] }),
    ]));
  });
});
