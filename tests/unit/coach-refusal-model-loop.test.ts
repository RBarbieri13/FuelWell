import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDefaultGoalPlan } from "@/lib/goal-context";
import type { CoachSseEvent } from "@/lib/coach/types";
import { makeSnapshot } from "./helpers";

const mocks = vi.hoisted(() => ({
  providerStream: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  readRevision: vi.fn(),
  committed: [] as unknown[],
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class AnthropicMock {
    messages = { stream: mocks.providerStream };
  },
}));

vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: mocks.rpc }) }));

vi.mock("@/lib/coach/tool-transaction", async (original) => ({
  ...await original<typeof import("@/lib/coach/tool-transaction")>(),
  loadToolReceipt: vi.fn(async () => null),
  commitCoachTool: vi.fn(async (_tx: unknown, _revision: unknown, _zone: unknown, _trace: unknown, result: unknown) => {
    mocks.committed.push(result);
    return result;
  }),
}));

const TARGETS = { calories: 2250, protein: 175, carbs: 240, fat: 75 };

vi.mock("@/lib/coach/server-snapshot", () => ({
  loadCoachDaySnapshot: vi.fn(async () => makeSnapshot({
    // Floor 1900 and ceiling 2600 around the 2250 kcal target.
    goalPlan: { ...buildDefaultGoalPlan({ goal: "maintain", targets: TARGETS }), id: "0b0f1a52-6c1d-4c58-9d55-7a1f3f0f6a11" },
  })),
}));

vi.mock("@/lib/coach/atomic-confirmation", () => ({
  readCoachActionRevision: mocks.readRevision,
  readCoachUndo: vi.fn(async () => null),
  checkCoachConfirmationUnused: vi.fn(async () => undefined),
  commitCoachConfirmation: vi.fn(async (...args: unknown[]) => { mocks.committed.push(args); }),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ host: "fuelwell.test" })),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

vi.mock("@/lib/coach/persistence", () => ({
  ensureConversation: vi.fn(async () => "conversation-1"),
  loadRecentMessages: vi.fn(async () => ({ messages: [] })),
  insertSupabaseAudit: vi.fn(async () => undefined),
  loadCoachKnowledge: vi.fn(async () => null),
  persistCoachKnowledge: vi.fn(async () => undefined),
  saveCoachUploadedArtifacts: vi.fn(async () => undefined),
  saveMessages: vi.fn(async () => undefined),
}));

const USAGE = { input_tokens: 10, output_tokens: 5 };

beforeEach(() => {
  mocks.committed.length = 0;
  mocks.providerStream.mockReset();
  mocks.readRevision.mockReset().mockResolvedValue("revision-1");
  mocks.createClient.mockReset().mockResolvedValue({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: { id: "user-1" } } })),
      getClaims: vi.fn(async () => ({ data: { claims: { sub: "user-1", session_id: "session-1" } }, error: null })),
    },
  });
  mocks.rpc.mockReset().mockImplementation(async (name: string) => ({ data: name === "coach_settle_usage" ? 0 : "reserved" }));
  process.env.ANTHROPIC_API_KEY = "configured-for-test";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fuelwell.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
});

function modelCallsUpdateGoalPlan(input: Record<string, unknown>) {
  const stream = (message: unknown) => ({ on: vi.fn(), finalMessage: vi.fn(async () => message) });
  mocks.providerStream
    .mockReturnValueOnce(stream({
      stop_reason: "tool_use", usage: USAGE,
      content: [{ type: "tool_use", id: "toolu_1", name: "update_goal_plan", input }],
    }))
    .mockReturnValueOnce(stream({ stop_reason: "end_turn", usage: USAGE, content: [{ type: "text", text: "Here is why." }] }));
}

async function askCoach(content: string) {
  const { POST } = await import("@/app/api/coach/turn/route");
  const response = await POST(new Request("https://fuelwell.test/api/coach/turn", {
    method: "POST",
    headers: { "content-type": "application/json", "x-fuelwell-expected-owner": "user-1" },
    body: JSON.stringify({ conversationId: "conversation-1", messages: [{ role: "user", content }] }),
  }));
  const events = (await response.text()).split("\n\n").filter(Boolean)
    .map((frame) => JSON.parse(frame.slice("data: ".length)) as CoachSseEvent);
  // The second provider round carries the tool result the model reads.
  const secondRound = mocks.providerStream.mock.calls[1]?.[0].messages.at(-1) as
    { content: Array<{ content: string; is_error?: boolean }> } | undefined;
  return { events, types: events.map((event) => event.type), toolResult: secondRound?.content[0] };
}

describe("COACH-REFUSAL a goal change the model asks for is refused with the numbers", () => {
  it("targets that do not agree reach the model as the refusal sentence, with no card and no write", async () => {
    // 40 g protein, 40 g carbs and 20 g fat are 500 kcal against a 2250 kcal target.
    modelCallsUpdateGoalPlan({ target_protein: 40, target_carbs: 40, target_fat: 20 });
    const turn = await askCoach("Set protein 40, carbs 40 and fat 20");

    expect(turn.toolResult?.is_error).toBe(true);
    expect(turn.toolResult?.content).toMatch(/^Not saved, because these targets do not agree\./);
    expect(turn.toolResult?.content).toContain("500 kcal");
    expect(turn.toolResult?.content).toContain("2250 kcal");
    expect(turn.toolResult?.content).not.toMatch(/confirm card|Paused/);
    expect(turn.types).not.toContain("confirm_required");
    expect(turn.types).toContain("turn_done");
    expect(mocks.committed).toEqual([]);
  });

  it("calories under the plan's floor are refused with the range instead of ending the turn", async () => {
    modelCallsUpdateGoalPlan({ target_calories: 1500 });
    const turn = await askCoach("Set my calories to 1500");

    expect(turn.types).not.toContain("error");
    expect(turn.types).toContain("turn_done");
    expect(turn.toolResult?.is_error).toBe(true);
    expect(turn.toolResult?.content).toBe(
      "Not saved, because a daily calorie target of 1500 kcal is outside this plan's range of 1900 to 2600 kcal. "
      + "No target was changed. Change the calorie floor or ceiling in the same request, or choose a target inside the range.",
    );
    expect(turn.types).not.toContain("confirm_required");
    expect(mocks.committed).toEqual([]);
  });

  it("a change that fits the plan still gets its confirm card", async () => {
    modelCallsUpdateGoalPlan({ target_calories: 2300 });
    const turn = await askCoach("Set my calories to 2300");

    expect(turn.types).toContain("confirm_required");
    expect(turn.toolResult?.is_error).toBeUndefined();
    expect(turn.toolResult?.content).toMatch(/^Paused:/);
    expect(mocks.committed).toEqual([]);
  });

  it("a failure while preparing the card gives the model a fixed sentence, never the error text", async () => {
    mocks.readRevision.mockRejectedValue(new Error('relation "coach_action_revisions" row 7f3a for user-1'));
    modelCallsUpdateGoalPlan({ target_calories: 2300 });
    const turn = await askCoach("Set my calories to 2300");

    expect(turn.types).not.toContain("error");
    expect(turn.types).toContain("turn_done");
    expect(turn.toolResult).toEqual({
      type: "tool_result", tool_use_id: "toolu_1", is_error: true,
      content: "This action could not be prepared, so nothing was changed. Tell the user it did not go through and that they can ask again.",
    });
    expect(JSON.stringify(turn.events)).not.toMatch(/coach_action_revisions|7f3a/);
    expect(turn.types).not.toContain("confirm_required");
    expect(mocks.committed).toEqual([]);
  });
});
