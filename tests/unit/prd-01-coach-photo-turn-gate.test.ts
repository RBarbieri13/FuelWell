import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolRunResult } from "@/lib/coach/types";
import { makeSnapshot } from "./helpers";

const mocks = vi.hoisted(() => ({
  providerStream: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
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

vi.mock("@/lib/coach/server-snapshot", () => ({ loadCoachDaySnapshot: vi.fn(async () => makeSnapshot()) }));
vi.mock("@/lib/coach/atomic-confirmation", () => ({
  readCoachActionRevision: vi.fn(async () => "revision-1"),
  commitCoachConfirmation: vi.fn(),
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

const MACROS = { name: "Lasagna", kcal: 620, protein: 32, carbs: 48, fat: 30, meal_slot: "dinner" };
// Every number is in the text, so without the image this would stand as user stated.
const STATED_TEXT = "This was my dinner: 620 calories, 32g protein, 48g carbs, 30g fat";
const PHOTO = { id: "photo-1", name: "plate.png", mediaType: "image/png", size: 3, kind: "image", data: "AAAA" };
const USAGE = { input_tokens: 10, output_tokens: 5 };

beforeEach(() => {
  mocks.committed.length = 0;
  mocks.providerStream.mockReset();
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

async function submit(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/coach/turn/route");
  const response = await POST(new Request("https://fuelwell.test/api/coach/turn", {
    method: "POST",
    headers: { "content-type": "application/json", "x-fuelwell-expected-owner": "user-1" },
    body: JSON.stringify({ conversationId: "conversation-1", ...body }),
  }));
  const text = await response.text();
  const result = mocks.committed[0] as ToolRunResult | undefined;
  const add = result?.mutations?.find((mutation) => mutation.kind === "add_meal");
  return {
    text,
    saves: mocks.committed.length,
    stored: add?.kind === "add_meal" ? add.meal.items[0].nutritionSource : undefined,
    modelResult: JSON.stringify(result?.modelResult),
  };
}

function modelCallsLogCustomMeal(declared: string) {
  const stream = (message: unknown) => ({ on: vi.fn(), finalMessage: vi.fn(async () => message) });
  mocks.providerStream
    .mockReturnValueOnce(stream({
      stop_reason: "tool_use", usage: USAGE,
      content: [{ type: "tool_use", id: "toolu_1", name: "log_custom_meal", input: { ...MACROS, macros_source: declared } }],
    }))
    .mockReturnValueOnce(stream({ stop_reason: "end_turn", usage: USAGE, content: [{ type: "text", text: "Logged." }] }));
}

// A meal on an image turn is no longer saved by that turn: it is held on a review card
// (tests/unit/prd-01-06-photo-review.test.ts covers the save on the tap).
const REVIEW_CARD = '"type":"confirm_required","toolName":"log_custom_meal"';
const REVIEW_NUMBERS = "620 kcal, 32 g protein, 48 g carbs, 30 g fat. These numbers are estimated from your photo";

describe("PRD-01.06 a meal proposed in a turn that carried an image is held as a photo estimate", () => {
  it("the model declares user_stated on an image turn: nothing is saved and the card is a photo estimate", async () => {
    modelCallsLogCustomMeal("user_stated");
    const turn = await submit({ messages: [{ role: "user", content: STATED_TEXT, attachments: [PHOTO] }] });

    expect(turn.saves).toBe(0);
    expect(turn.text).toContain(REVIEW_CARD);
    expect(turn.text).toContain(REVIEW_NUMBERS);
    expect(turn.text).toContain('"macros_source":"photo_estimate"');
    expect(turn.text).not.toMatch(/user-entered|user_stated|food database|meal_logged/);
    // The second provider round carries the tool result the model reads.
    const toolResult = JSON.stringify(mocks.providerStream.mock.calls[1][0].messages.at(-1));
    expect(toolResult).toContain("Paused: nothing was saved.");
    expect(toolResult).not.toMatch(/user-entered|user_stated/);
  });

  // Every meal the model proposes waits for its card (tests/unit/prd-01-06-photo-review.test.ts
  // covers the save on the tap); the card carries the source the tap will store.
  it("the same message without an image keeps user_stated on its card, so the image is what decides", async () => {
    modelCallsLogCustomMeal("user_stated");
    const turn = await submit({ messages: [{ role: "user", content: STATED_TEXT }] });

    expect(turn.saves).toBe(0);
    expect(turn.text).toContain(REVIEW_CARD);
    expect(turn.text).toContain('"macros_source":"user_stated"');
    expect(turn.text).toContain("Save this meal to dinner? Lasagna: 620 kcal, 32 g protein, 48 g carbs, 30 g fat.");
    expect(turn.text).not.toMatch(/photo/i);
  });

  it("the model may not upgrade its own numbers to user_stated", async () => {
    modelCallsLogCustomMeal("user_stated");
    const turn = await submit({ messages: [{ role: "user", content: "That lasagna was my dinner, save it" }] });

    expect(turn.saves).toBe(0);
    expect(turn.text).toContain(REVIEW_CARD);
    expect(turn.text).toContain('"macros_source":"estimate"');
    expect(turn.text).not.toMatch(/user_stated|user-entered|photo/i);
  });

  it("a card tap with no token that claims user_stated on an image turn is held as a photo estimate too", async () => {
    const turn = await submit({
      messages: [{ role: "user", content: "620 32 48 30", attachments: [PHOTO] }],
      confirmedTool: { name: "log_custom_meal", input: { ...MACROS, macros_source: "user_stated" } },
    });

    expect(turn.saves).toBe(0);
    expect(turn.text).toContain(REVIEW_CARD);
    expect(turn.text).toContain(REVIEW_NUMBERS);
    expect(turn.text).not.toMatch(/user-entered|user_stated|meal_logged/);
    expect(mocks.providerStream).not.toHaveBeenCalled();
  });

  it("the typed fast path on an image turn is held as a photo estimate, and saved as a description estimate without one", async () => {
    const withPhoto = await submit({ messages: [{ role: "user", content: "log lasagna 620 calories for dinner", attachments: [PHOTO] }] });
    expect(withPhoto.saves).toBe(0);
    expect(withPhoto.text).toContain(REVIEW_CARD);
    expect(withPhoto.text).toContain("Save this photo estimate to dinner?");
    expect(withPhoto.text).not.toMatch(/meal_logged|description/);

    mocks.committed.length = 0;
    const typed = await submit({ messages: [{ role: "user", content: "log lasagna 620 calories for dinner" }] });
    expect(typed.stored).toBe("description_estimate");
    expect(mocks.providerStream).not.toHaveBeenCalled();
  });
});
