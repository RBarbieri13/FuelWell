import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachMutation, CoachSseEvent, ToolRunResult } from "@/lib/coach/types";
import { PHOTO_REVIEW, photoMealUse, photoReviewTarget } from "@/lib/coach/photo-review";
import { actionId } from "@/lib/coach/action-id";
import { makeSnapshot } from "./helpers";

const mocks = vi.hoisted(() => ({
  providerStream: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  readRevision: vi.fn(),
  snapshot: vi.fn(),
  checkUnused: vi.fn(),
  commitConfirmation: vi.fn(),
  receipts: new Map<string, unknown>(),
  commitTool: vi.fn(),
  photoReview: vi.fn(),
  cardUses: new Map<string, "cancelled" | "saved">(),
  photoUses: new Set<string>(),
  staleReceipt: false,
  audit: vi.fn(),
  history: vi.fn(),
  saveMessages: vi.fn(),
  currentUser: "user-1",
  session: "session-1" as string | null,
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class AnthropicMock {
    messages = { stream: mocks.providerStream };
  },
}));

vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: mocks.rpc }) }));

vi.mock("@/lib/coach/tool-transaction", async (original) => ({
  ...await original<typeof import("@/lib/coach/tool-transaction")>(),
  // Receipts as the database keeps them: one saved result for each request id.
  loadToolReceipt: vi.fn(async (tx: { request: string }) => {
    if (mocks.staleReceipt) { mocks.staleReceipt = false; return null; }
    return mocks.receipts.get(tx.request) ?? null;
  }),
  commitCoachTool: vi.fn(async (tx: { request: string }, _revision: unknown, _zone: unknown, _trace: unknown, result: unknown) => {
    mocks.commitTool(tx, result);
    mocks.receipts.set(tx.request, result);
    return result;
  }),
  // commit_coach_photo_review as the migration defines it: one card use and one photo use
  // a card, checked and recorded together with the save.
  commitCoachPhotoReview: vi.fn(async (
    tx: { request: string }, card: { nonceHash: string; expiresAt: number; photoId: string }, _zone: unknown, _trace: unknown,
    save: { result: unknown } | null,
  ) => {
    const answer = (() => {
      if (mocks.receipts.has(tx.request)) return save ? { outcome: "replayed", result: mocks.receipts.get(tx.request) } : { outcome: "replayed" };
      if (card.expiresAt <= Date.now()) return { outcome: "unavailable" };
      if (mocks.cardUses.has(card.nonceHash)) return { outcome: "used" };
      if (!save) { mocks.cardUses.set(card.nonceHash, "cancelled"); return { outcome: "cancelled" }; }
      mocks.cardUses.set(card.nonceHash, "saved");
      if (mocks.photoUses.has(card.photoId)) return { outcome: "other_card" };
      mocks.photoUses.add(card.photoId);
      mocks.commitTool(tx, save.result);
      mocks.receipts.set(tx.request, save.result);
      return { outcome: "saved", result: save.result };
    })();
    mocks.photoReview(card, save ? "save" : "cancel", answer.outcome);
    return answer;
  }),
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
  loadRecentMessages: mocks.history,
  insertSupabaseAudit: vi.fn(async (_supabase: unknown, row: unknown) => mocks.audit(row)),
  loadCoachKnowledge: vi.fn(async () => null),
  persistCoachKnowledge: vi.fn(async () => undefined),
  saveCoachUploadedArtifacts: vi.fn(async () => undefined),
  saveMessages: vi.fn(async (_supabase: unknown, _conversation: unknown, rows: unknown, key: unknown) => mocks.saveMessages(rows, key)),
}));

const PHOTO = { id: "photo-1", name: "plate.png", mediaType: "image/png", size: 3, kind: "image", data: "AAAA" };
const USAGE = { input_tokens: 10, output_tokens: 5 };
const PHOTO_NOTE = "Macro source: estimate from your photo; review before relying on it.";
const AFTER_PHOTO = { messages: [{ id: "photo-row", role: "user", content: "what is on this plate?", artifacts: [], image: true }, { role: "assistant", content: "Chicken and rice.", artifacts: [] }] };
const fixedDay = makeSnapshot();

beforeEach(() => {
  for (const mock of Object.values(mocks)) if (typeof mock === "function") mock.mockReset();
  mocks.receipts.clear();
  mocks.cardUses.clear();
  mocks.photoUses.clear();
  mocks.staleReceipt = false;
  mocks.currentUser = "user-1";
  mocks.session = "session-1";
  mocks.readRevision.mockResolvedValue("revision-1");
  mocks.snapshot.mockImplementation(async () => structuredClone(fixedDay));
  mocks.checkUnused.mockResolvedValue(undefined);
  mocks.commitConfirmation.mockResolvedValue(undefined);
  mocks.audit.mockResolvedValue(undefined);
  mocks.history.mockResolvedValue({ messages: [] });
  mocks.createClient.mockImplementation(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: { id: mocks.currentUser } } })),
      getClaims: vi.fn(async () => ({ data: { claims: { sub: mocks.currentUser, session_id: mocks.session } }, error: null })),
    },
  }));
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "coach_settle_usage" ? 0 : "reserved" }));
  process.env.ANTHROPIC_API_KEY = "configured-for-test";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fuelwell.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
});

afterEach(() => {
  vi.restoreAllMocks();
});

function modelCalls(...calls: Array<{ name: string; input: Record<string, unknown> }>) {
  const stream = (message: unknown) => ({ on: vi.fn(), finalMessage: vi.fn(async () => message) });
  mocks.providerStream
    .mockReturnValueOnce(stream({
      stop_reason: "tool_use", usage: USAGE,
      content: calls.map((call, index) => ({ type: "tool_use", id: `toolu_${index + 1}`, ...call })),
    }))
    .mockReturnValueOnce(stream({ stop_reason: "end_turn", usage: USAGE, content: [{ type: "text", text: "Check the card." }] }));
}

type Card = Extract<CoachSseEvent, { type: "confirm_required" }>;

async function post(body: Record<string, unknown>) {
  const providerCallsBefore = mocks.providerStream.mock.calls.length;
  const { POST } = await import("@/app/api/coach/turn/route");
  const response = await POST(new Request("https://fuelwell.test/api/coach/turn", {
    method: "POST",
    headers: { "content-type": "application/json", "x-fuelwell-expected-owner": mocks.currentUser },
    body: JSON.stringify({ conversationId: "conversation-1", ...body }),
  }));
  const events = (await response.text()).split("\n\n").filter(Boolean)
    .map((frame) => JSON.parse(frame.slice("data: ".length)) as CoachSseEvent);
  const secondRound = mocks.providerStream.mock.calls[providerCallsBefore + 1]?.[0].messages.at(-1) as
    { content: Array<{ content: string; is_error?: boolean }> } | undefined;
  return {
    events,
    text: events.map((event) => event.type === "text_delta" ? event.text : "").join(""),
    cards: events.filter((event): event is Card => event.type === "confirm_required"),
    artifacts: events.flatMap((event) => event.type === "artifact" ? [event.artifact] : []),
    mutations: events.flatMap((event) => event.type === "mutation" ? event.mutations : []),
    toolResults: secondRound?.content ?? [],
  };
}

const saves = () => mocks.commitTool.mock.calls.map(([, result]) => result as ToolRunResult);
// History as the route saved it, turn by turn, with the row ids saveMessages gives the rows,
// cut to the 20 newest rows the route asks for.
const saved = () => ({
  messages: mocks.saveMessages.mock.calls.flatMap(([rows, key]) =>
    (rows as Array<{ role: string; content: string; image?: boolean; photo?: string }>)
      .map(({ role, content, image, photo }) => ({
        id: actionId("conversation-1", key as string, role), role, content, artifacts: [],
        ...(image ? { image: true as const } : {}), ...(photo ? { photo } : {}),
      }))).slice(-20),
});
function savedMeal(index = 0) {
  const added = saves()[index]?.mutations?.find((mutation): mutation is Extract<CoachMutation, { kind: "add_meal" }> => mutation.kind === "add_meal");
  return added?.meal;
}
const tap = (card: Card, extra: Record<string, unknown> = {}) => post({
  messages: [{ role: "user", content: "Yes — go ahead." }],
  confirmedTool: { name: card.toolName, input: card.input, token: card.token, ...extra },
});

// The first import of the route compiles it; on a busy machine that alone can pass a test's time limit.
beforeAll(async () => { await import("@/app/api/coach/turn/route"); }, 60_000);

describe("PRD-01.06 a meal that comes from an image is held for review and saved only on the tap", () => {
  it.each([
    ["log_meal", { food_id: "chicken breast", portion: 150, meal_slot: "lunch" }, "Chicken breast, grilled (150 g): 248 kcal, 47 g protein, 0 g carbs, 6 g fat"],
    ["log_custom_meal", { name: "Lasagna", kcal: 620, protein: 32, carbs: 48, fat: 30, meal_slot: "lunch", macros_source: "user_stated" }, "Lasagna: 620 kcal, 32 g protein, 48 g carbs, 30 g fat"],
    ["log_recipe_as_meal", { recipe_id: "greek-yogurt-power-bowl", servings: 2, meal_slot: "lunch" }, "Greek yogurt power bowl (2 servings): 720 kcal, 60 g protein, 76 g carbs, 18 g fat"],
  ])("%s on an image turn saves nothing, shows the numbers, then saves once as a photo estimate", async (name, input, numbers) => {
    modelCalls({ name, input });
    const turn = await post({ messages: [{ role: "user", content: "620 calories, 32g protein, 48g carbs, 30g fat. Log what is on this plate", attachments: [PHOTO] }] });

    // Nothing is saved or shown as saved by the turn that proposed it.
    expect(saves()).toEqual([]);
    expect(turn.artifacts).toEqual([]);
    expect(turn.mutations).toEqual([]);
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(turn.cards).toHaveLength(1);
    const card = turn.cards[0];
    expect(card.toolName).toBe(name);
    expect(card.prompt).toBe(`Save this photo estimate to lunch? ${numbers}. These numbers are estimated from your photo, so check them before you save.`);
    expect(JSON.stringify(card)).not.toMatch(/user_stated|user-entered|Manual entry|food database|Verified match/);
    // The model is told it is paused and that nothing was saved.
    expect(turn.toolResults).toEqual([{ type: "tool_result", tool_use_id: "toolu_1", content: JSON.stringify({ saved: false, paused: PHOTO_REVIEW.paused }) }]);
    expect(PHOTO_REVIEW.paused).toMatch(/^Paused: nothing was saved\./);
    expect(mocks.saveMessages.mock.calls[0][0][1]).toMatchObject({ role: "assistant", toolCalls: [], artifacts: [] });

    const confirmed = await tap(card);

    expect(saves()).toHaveLength(1);
    expect(confirmed.text).toBe(PHOTO_REVIEW.saved);
    const meal = savedMeal()!;
    expect(meal.items.map((item) => item.nutritionSource)).toEqual(["photo_estimate"]);
    // Exactly the values the card showed.
    expect(card.prompt).toContain(`${meal.items[0].name}${meal.items[0].servings === 1 ? "" : ` (${meal.items[0].servings} servings)`}: ${meal.items[0].calories} kcal, ${meal.items[0].protein} g protein, ${meal.items[0].carbs} g carbs, ${meal.items[0].fat} g fat`);
    expect(meal.mealType).toBe("lunch");
    const shown = JSON.stringify([confirmed.artifacts, saves()[0].modelResult]);
    expect(confirmed.artifacts).toHaveLength(1);
    expect((confirmed.artifacts[0] as unknown as { goalImpact: { confidence: string; sourceNote: string } }).goalImpact)
      .toMatchObject({ confidence: "estimate", source: "estimate", sourceNote: PHOTO_NOTE });
    expect(shown).not.toMatch(/user-entered|food database|"confidence":"(database|manual|exact)"/);
    expect(confirmed.mutations.map((mutation) => mutation.kind)).toEqual(["add_meal"]);
    expect(mocks.audit.mock.calls.map(([row]) => row.resultSummary)).toEqual(["mutation-requested"]);
  });

  it("a photo in one turn, then 'yes log that' in the next: held, and a photo estimate when saved", async () => {
    mocks.providerStream.mockReturnValueOnce({ on: vi.fn(), finalMessage: vi.fn(async () => ({ stop_reason: "end_turn", usage: USAGE, content: [{ type: "text", text: "Chicken and rice." }] })) });
    await post({ messages: [{ role: "user", content: "what is on this plate?", attachments: [PHOTO] }] });
    // The turn that carried the image says so on its own row.
    expect(mocks.saveMessages.mock.calls[0][0][0]).toEqual({ role: "user", content: "what is on this plate?", image: true });

    mocks.history.mockResolvedValue(AFTER_PHOTO);
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "dinner" } });
    const next = await post({ messages: [{ role: "user", content: "yes log that" }] });

    expect(saves()).toEqual([]);
    expect(next.cards).toHaveLength(1);
    expect(next.cards[0].prompt).toContain("Save this photo estimate to dinner? Chicken breast, grilled (150 g): 248 kcal");
    // A typed turn does not carry the image forward on its own row.
    expect(mocks.saveMessages.mock.calls[1][0][0]).toEqual({ role: "user", content: "yes log that" });

    await tap(next.cards[0]);
    expect(savedMeal()!.items[0].nutritionSource).toBe("photo_estimate");
    // The tap carries no image either: what follows it is an ordinary turn.
    expect(mocks.saveMessages.mock.calls[2][0][0]).toEqual({ role: "user", content: "Yes — go ahead." });
  });

  it("a button tap is held on the turn after a photo; a meal typed with its own calories is the member's and saved at once", async () => {
    mocks.history.mockResolvedValue(AFTER_PHOTO);
    const button = await post({
      messages: [{ role: "user", content: "Log it" }],
      confirmedTool: { name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "dinner" }, mode: "propose" },
    });

    expect(saves()).toEqual([]);
    expect(button.cards).toHaveLength(1);
    expect(button.text).toBe(PHOTO_REVIEW.replyCard);
    expect(button.artifacts).toEqual([]);

    const typed = await post({ messages: [{ role: "user", content: "log lasagna 620 calories for dinner" }] });
    expect(typed.cards).toEqual([]);
    expect(typed.text).not.toBe(PHOTO_REVIEW.replyCard);
    expect(saves()).toHaveLength(1);
    expect(savedMeal(0)!.items[0]).toMatchObject({ nutritionSource: "description_estimate", calories: 620 });
    expect(JSON.stringify([typed.artifacts, saves()[0].modelResult])).not.toMatch(/photo/i);
    expect(mocks.providerStream).not.toHaveBeenCalled();
  });

  it("a second tap or a retry of the tap does not save twice", async () => {
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } });
    const { cards: [card] } = await post({ messages: [{ role: "user", content: "log this", attachments: [PHOTO] }] });

    await tap(card);
    const again = await tap(card);

    expect(saves()).toHaveLength(1);
    expect(again.text).toBe(PHOTO_REVIEW.alreadySaved);
    expect(again.mutations.map((mutation) => mutation.kind)).toEqual(["add_meal"]);
    const replay = mocks.audit.mock.calls.map(([row]) => row).filter((row) => row.resultSummary === "receipt-replayed");
    expect(replay).toHaveLength(1);
    expect(replay[0].replayOf).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("the tap cannot be forged, changed or used by another account or session", async () => {
    modelCalls({ name: "log_custom_meal", input: { name: "Lasagna", kcal: 620, protein: 32, carbs: 48, fat: 30, meal_slot: "lunch" } });
    const { cards: [card] } = await post({ messages: [{ role: "user", content: "log this", attachments: [PHOTO] }] });
    const refused = "I couldn't verify that confirmation. Ask me to do it again for a fresh card.";
    const reasons = () => mocks.audit.mock.calls.map(([row]) => [row.resultSummary, row.args.reason]);

    // Lower numbers than the card showed.
    const changed = await post({
      messages: [{ role: "user", content: "Yes — go ahead." }],
      confirmedTool: { name: card.toolName, input: { ...(card.input as object), kcal: 200 }, token: card.token },
    });
    const [payload, signature] = card.token.split(".");
    const forged = await tap({ ...card, token: `${payload}.${signature.slice(0, -2)}AA` });
    const otherTool = await post({
      messages: [{ role: "user", content: "Yes — go ahead." }],
      confirmedTool: { name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" }, token: card.token },
    });
    mocks.session = "session-2";
    const otherSession = await tap(card);
    mocks.session = "session-1";
    mocks.currentUser = "user-2";
    const otherAccount = await tap(card);

    for (const turn of [changed, forged, otherTool, otherSession, otherAccount]) expect(turn.text).toBe(refused);
    expect(saves()).toEqual([]);
    expect(reasons()).toEqual([
      ["rejected-confirmed-tool", "wrong_input"], ["rejected-confirmed-tool", "invalid_signature"],
      ["rejected-confirmed-tool", "wrong_tool"], ["rejected-confirmed-tool", "wrong_session"], ["rejected-confirmed-tool", "wrong_user"],
    ]);
    expect(mocks.checkUnused).not.toHaveBeenCalled();
  });

  it("a card whose meal is no longer what the tool would save saves nothing", async () => {
    const { issueCoachConfirmationToken } = await import("@/lib/coach/confirmation");
    const input = { food_id: "chicken breast", portion: 150, meal_slot: "lunch" };
    // Signed for 100 kcal where the tool computes 248 for this input.
    const shown = { id: "x", mealType: "lunch" as const, name: "Chicken breast, grilled", loggedAt: "", items: [{ id: "y", name: "Chicken breast, grilled (150 g)", servings: 1, nutritionSource: "photo_estimate" as const, calories: 100, protein: 47, carbs: 0, fat: 6 }] };
    const token = issueCoachConfirmationToken({
      sessionId: "session-1", userId: "user-1", conversationId: "conversation-1", toolName: "log_meal", input,
      target: photoReviewTarget(fixedDay.date, shown), subject: "photo-row",
    })!;

    const turn = await tap({ type: "confirm_required", toolName: "log_meal", input, prompt: "", token });

    expect(turn.text).toBe(PHOTO_REVIEW.stale);
    expect(saves()).toEqual([]);
    expect(turn.artifacts).toEqual([]);
    expect(turn.mutations).toEqual([]);
  });

  it("cancel saves nothing and uses the card up; cancel after the save leaves the meal saved", async () => {
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } });
    const { cards: [card] } = await post({ messages: [{ role: "user", content: "log this", attachments: [PHOTO] }] });

    const cancelled = await tap(card, { mode: "cancel" });
    expect(cancelled.text).toBe(PHOTO_REVIEW.cancelled);
    // The cancel is one database call that uses the card and saves nothing.
    expect(mocks.photoReview.mock.calls).toEqual([[expect.objectContaining({ nonceHash: expect.any(String) }), "cancel", "cancelled"]]);
    expect(mocks.commitConfirmation).not.toHaveBeenCalled();

    // The database now reports the card as used by a cancel.
    const { CoachConfirmationOutcome } = await import("@/lib/coach/action-failure");
    mocks.checkUnused.mockRejectedValue(new CoachConfirmationOutcome("used", "That confirmation was already used.", "cancelled"));
    const late = await tap(card);
    expect(late.text).toContain("the card was cancelled, so nothing was changed");
    expect(saves()).toEqual([]);

    mocks.checkUnused.mockReset().mockResolvedValue(undefined);
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 120, meal_slot: "lunch" } });
    const { cards: [second] } = await post({ messages: [{ role: "user", content: "log this", attachments: [PHOTO] }] });
    await tap(second);
    const afterSave = await tap(second, { mode: "cancel" });
    expect(afterSave.text).toBe(PHOTO_REVIEW.cancelAfterSave);
    expect(saves()).toHaveLength(1);
    expect(mocks.photoReview.mock.calls.filter(([, kind]) => kind === "cancel")).toHaveLength(1);
  });

  it("one card a turn: a second meal from the same photo is refused, not saved", async () => {
    modelCalls(
      { name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } },
      { name: "log_custom_meal", input: { name: "Rice", kcal: 260, protein: 5, carbs: 56, fat: 1, meal_slot: "lunch" } },
    );
    const turn = await post({ messages: [{ role: "user", content: "log this plate", attachments: [PHOTO] }] });

    expect(saves()).toEqual([]);
    expect(turn.cards).toHaveLength(1);
    expect(turn.toolResults[1]).toEqual({
      type: "tool_result", tool_use_id: "toolu_2", is_error: true,
      content: JSON.stringify({ saved: false, error: PHOTO_REVIEW.oneAtATime }),
    });
  });

  it("when no card can be issued the meal is not saved either", async () => {
    mocks.session = null;
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } });
    const turn = await post({ messages: [{ role: "user", content: "log this", attachments: [PHOTO] }] });

    expect(saves()).toEqual([]);
    expect(turn.cards).toEqual([]);
    expect(turn.toolResults[0]).toMatchObject({ is_error: true, content: JSON.stringify({ saved: false, error: PHOTO_REVIEW.unavailable }) });
  });
});

describe("PRD-01.06 an edit on an image turn is stored and shown as a photo estimate", () => {
  const lunch = fixedDay.meals.find((meal) => meal.id === "sample-lunch")!;

  async function proposeEdit(content: string, attachments: unknown[] | undefined, patch: Record<string, unknown>, claimed?: string) {
    modelCalls({ name: "edit_meal", input: { meal_id: "sample-lunch", patch, ...(claimed ? { macros_source: claimed } : {}) } });
    const turn = await post({ messages: [{ role: "user", content, ...(attachments ? { attachments } : {}) }] });
    return turn.cards[0];
  }
  async function confirmEdit(card: Card) {
    const turn = await tap(card);
    const [, mutation] = mocks.commitConfirmation.mock.calls.at(-1) as [unknown, Extract<CoachMutation, { kind: "update_meal" }>];
    return { turn, item: mutation.meal.items[0], impact: (turn.artifacts[0] as unknown as { goalImpact: { confidence: string; sourceNote: string } }).goalImpact };
  }

  it("numbers read from a photo: the card shows them with the photo label and the save stores it", async () => {
    // The model claims the user typed them.
    const card = await proposeEdit("fix my lunch from this photo", [PHOTO], { kcal: 900 }, "user_stated");

    expect(card.input).toEqual({ meal_id: "sample-lunch", patch: { kcal: 900 }, macros_source: "photo_estimate" });
    expect(card.prompt).toBe(`Edit Chicken rice bowl? New totals: 1160 kcal, 48 g protein, 56 g carbs, 8 g fat. ${PHOTO_NOTE}`);
    expect(mocks.commitConfirmation).not.toHaveBeenCalled();

    const { item, impact, turn } = await confirmEdit(card);
    expect(item).toMatchObject({ calories: 900, nutritionSource: "photo_estimate" });
    expect(impact).toMatchObject({ confidence: "estimate", sourceNote: PHOTO_NOTE });
    expect(JSON.stringify(turn.artifacts)).not.toMatch(/user-entered|food database/);
    expect(lunch.items[0].calories).toBe(330);
  });

  it("numbers the user typed keep the manual label on the card and in what the tap stores", async () => {
    const card = await proposeEdit("change my lunch to 900 calories", undefined, { kcal: 900 });

    expect(card.input).toMatchObject({ macros_source: "user_stated" });
    expect(card.prompt).toContain("New totals: 1160 kcal");
    expect(card.prompt).toContain("Macro source: user-entered.");
    // The confirming tap is another turn whose text states no number.
    const { item, impact } = await confirmEdit(card);
    expect(item).toMatchObject({ calories: 900, nutritionSource: "manual" });
    expect(impact).toMatchObject({ confidence: "manual", sourceNote: "Macro source: user-entered." });
  });

  it("numbers the model chose are an estimate whatever it claims", async () => {
    const card = await proposeEdit("my lunch was bigger than that", undefined, { kcal: 900, protein: 60 }, "user_stated");

    expect(card.input).toMatchObject({ macros_source: "description_estimate" });
    const { item, impact } = await confirmEdit(card);
    expect(item.nutritionSource).toBe("description_estimate");
    expect(impact.sourceNote).toBe("Macro source: estimate from your description; review before relying on it.");
  });

  it("a rename leaves the numbers and their source alone, and the card says nothing new about them", async () => {
    const stored = structuredClone(fixedDay);
    stored.meals[1].items[0].nutritionSource = "food_database";
    mocks.snapshot.mockImplementation(async () => structuredClone(stored));
    const card = await proposeEdit("rename lunch", [PHOTO], { name: "Chicken bowl" }, "photo_estimate");

    expect(card.input).toEqual({ meal_id: "sample-lunch", patch: { name: "Chicken bowl" } });
    expect(card.prompt).toBe("Edit Chicken rice bowl?");
    const { item, impact } = await confirmEdit(card);
    expect(item).toMatchObject({ name: "Chicken bowl", calories: 330, nutritionSource: "food_database" });
    expect(impact.sourceNote).toBe("Macro source: FuelWell food database.");
  });
});

describe("PRD-01.06 a turn with no image saves as before", () => {
  it("the model's log_meal is saved in the same turn as database data, with no card", async () => {
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } });
    const turn = await post({ messages: [{ role: "user", content: "log 150 g chicken breast for lunch please" }] });

    expect(saves()).toHaveLength(1);
    expect(turn.cards).toEqual([]);
    expect(savedMeal()!.items[0].nutritionSource).toBe("food_database");
    expect(turn.artifacts).toHaveLength(1);
    expect(turn.mutations.map((mutation) => mutation.kind)).toEqual(["add_meal"]);
    expect(mocks.saveMessages.mock.calls[0][0][0]).toEqual({ role: "user", content: "log 150 g chicken breast for lunch please" });
  });

  it("the typed fast path and a button tap save at once", async () => {
    const typed = await post({ messages: [{ role: "user", content: "log lasagna 620 calories for dinner" }] });
    const button = await post({
      messages: [{ role: "user", content: "Log it" }],
      confirmedTool: { name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "dinner" }, mode: "propose" },
    });

    expect(saves()).toHaveLength(2);
    expect([typed.cards, button.cards]).toEqual([[], []]);
    expect(savedMeal(0)!.items[0].nutritionSource).toBe("description_estimate");
    expect(savedMeal(1)!.items[0].nutritionSource).toBe("food_database");
    expect(typed.text).not.toBe(PHOTO_REVIEW.replyCard);
  });

  it("a meal typed after a photo meal was reviewed and saved is the member's own, saved at once", async () => {
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } });
    const { cards: [card] } = await post({ messages: [{ role: "user", content: "log this", attachments: [PHOTO] }] });
    mocks.history.mockResolvedValue(saved());
    await tap(card);
    expect(saves()).toHaveLength(1);

    mocks.history.mockResolvedValue(saved());
    modelCalls({ name: "log_custom_meal", input: { name: "Lasagna", kcal: 620, protein: 32, carbs: 48, fat: 30, meal_slot: "dinner", macros_source: "user_stated" } });
    const typed = await post({ messages: [{ role: "user", content: "Dinner was lasagna: 620 calories, 32g protein, 48g carbs, 30g fat" }] });

    expect(typed.cards).toEqual([]);
    expect(saves()).toHaveLength(2);
    expect(savedMeal(1)!.items[0]).toMatchObject({ nutritionSource: "manual", calories: 620, protein: 32, carbs: 48, fat: 30 });
    expect(typed.artifacts).toHaveLength(1);
  });

  it("an image two turns back does not hold a typed log", async () => {
    mocks.history.mockResolvedValue({ messages: [
      ...AFTER_PHOTO.messages,
      { role: "user", content: "thanks", artifacts: [] }, { role: "assistant", content: "Any time.", artifacts: [] },
    ] });
    await post({ messages: [{ role: "user", content: "log lasagna 620 calories for dinner" }] });

    expect(saves()).toHaveLength(1);
  });
});

describe("PRD-01.06 a photo stays open until a review card for it is saved", () => {
  const answer = (text: string) => mocks.providerStream.mockReturnValueOnce({
    on: vi.fn(), finalMessage: vi.fn(async () => ({ stop_reason: "end_turn", usage: USAGE, content: [{ type: "text", text }] })),
  });
  const chicken = { name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } };
  async function turn(content: string, extra: Record<string, unknown> = {}) {
    mocks.history.mockResolvedValue(saved());
    return post({ messages: [{ role: "user", content, ...extra }] });
  }
  async function tapNow(card: Card, extra: Record<string, unknown> = {}) {
    mocks.history.mockResolvedValue(saved());
    return tap(card, extra);
  }

  it("photo, a question, then 'ok log it': held for the card, then saved once as a photo estimate", async () => {
    answer("Chicken and rice.");
    await turn("what is on this plate?", { attachments: [PHOTO] });
    answer("About 47 g.");
    await turn("how much protein is that?");
    modelCalls(chicken);
    const logIt = await turn("ok log it");

    expect(saves()).toEqual([]);
    expect(logIt.artifacts).toEqual([]);
    expect(logIt.cards).toHaveLength(1);
    expect(logIt.cards[0].prompt).toMatch(/^Save this photo estimate to lunch\? Chicken breast, grilled \(150 g\): 248 kcal/);

    const confirmed = await tapNow(logIt.cards[0]);
    expect(confirmed.text).toBe(PHOTO_REVIEW.saved);
    expect(saves()).toHaveLength(1);
    expect(savedMeal()!.items.map((item) => item.nutritionSource)).toEqual(["photo_estimate"]);
    expect(JSON.stringify(saves()[0].modelResult)).not.toMatch(/database/i);
  });

  it("typed 'yes' twice after a photo: every proposal is a card, and of three cards for one photo only one saves", async () => {
    modelCalls(chicken);
    const first = await turn("log what is on this plate", { attachments: [PHOTO] });
    modelCalls(chicken);
    const second = await turn("yes");
    modelCalls(chicken);
    const third = await turn("yes, save it");

    expect(saves()).toEqual([]);
    for (const step of [first, second, third]) expect(step.cards).toHaveLength(1);

    expect((await tapNow(first.cards[0])).text).toBe(PHOTO_REVIEW.saved);
    expect((await tapNow(second.cards[0])).text).toBe(PHOTO_REVIEW.otherCardSaved);
    expect((await tapNow(third.cards[0])).text).toBe(PHOTO_REVIEW.otherCardSaved);
    expect(saves()).toHaveLength(1);
    expect(savedMeal()!.items[0].nutritionSource).toBe("photo_estimate");
    // All three cards carried the one photo.
    expect(new Set(mocks.photoReview.mock.calls.map(([card]) => card.photoId)).size).toBe(1);
  });

  it("a cancel leaves the photo open: a later 'log it' gets a fresh card, not a save", async () => {
    modelCalls(chicken);
    const first = await turn("log what is on this plate", { attachments: [PHOTO] });
    expect((await tapNow(first.cards[0], { mode: "cancel" })).text).toBe(PHOTO_REVIEW.cancelled);
    modelCalls(chicken);
    const again = await turn("actually, log it");

    expect(saves()).toEqual([]);
    expect(again.cards).toHaveLength(1);
    expect((await tapNow(again.cards[0])).text).toBe(PHOTO_REVIEW.saved);
    expect(savedMeal()!.items[0].nutritionSource).toBe("photo_estimate");
  });

  it("a second food on the photo turn is refused there, and after the first card is saved it still needs its own card", async () => {
    const rice = { name: "log_meal", input: { food_id: "white rice", portion: 150, meal_slot: "lunch" } };
    modelCalls(chicken, rice);
    const plate = await turn("log this plate", { attachments: [PHOTO] });
    expect(plate.cards).toHaveLength(1);
    expect(plate.toolResults[1]).toMatchObject({ is_error: true, content: JSON.stringify({ saved: false, error: PHOTO_REVIEW.oneAtATime }) });
    expect((await tapNow(plate.cards[0])).text).toBe(PHOTO_REVIEW.saved);

    modelCalls(rice);
    const next = await turn("now log the rice");
    expect(saves()).toHaveLength(1);
    expect(next.cards).toHaveLength(1);
    expect(next.artifacts).toEqual([]);
    expect((await tapNow(next.cards[0])).text).toBe(PHOTO_REVIEW.saved);
    expect(saves()).toHaveLength(2);
    expect([savedMeal(0), savedMeal(1)].map((meal) => meal!.items[0].nutritionSource)).toEqual(["photo_estimate", "photo_estimate"]);
  });

  it("a saved card for another meal does not release the photo: the plate still needs its own card", async () => {
    answer("Chicken and rice.");
    await turn("what is on this plate?", { attachments: [PHOTO] });
    modelCalls({ name: "log_custom_meal", input: { name: "Oatmeal", kcal: 300, protein: 10, carbs: 54, fat: 6, meal_slot: "breakfast" } });
    const oatmeal = await turn("log my oatmeal from this morning");
    expect(oatmeal.cards).toHaveLength(1);
    expect((await tapNow(oatmeal.cards[0])).text).toBe(PHOTO_REVIEW.saved);

    modelCalls(chicken);
    const plate = await turn("now log the plate");
    expect(saves()).toHaveLength(1);
    expect(plate.cards).toHaveLength(1);
    expect(plate.artifacts).toEqual([]);
    expect(JSON.stringify(plate.events)).not.toMatch(/food database/i);
  });

  it("a custom meal the model fills in beyond the numbers the member typed is still held while a photo is in view", async () => {
    answer("Chicken and rice.");
    await turn("what is on this plate?", { attachments: [PHOTO] });
    modelCalls({ name: "log_custom_meal", input: { name: "Oatmeal", kcal: 300, protein: 10, carbs: 54, fat: 6, meal_slot: "breakfast", macros_source: "user_stated" } });
    const typed = await turn("breakfast was oatmeal, 300 calories, 10g protein");

    expect(saves()).toEqual([]);
    expect(typed.cards).toHaveLength(1);
  });

  it("a meal the member types with its own calories after a photo is theirs: saved at once, not as a photo estimate", async () => {
    answer("Chicken and rice.");
    await turn("what is on this plate?", { attachments: [PHOTO] });
    const typed = await turn("log oatmeal 300 calories for breakfast");

    expect(typed.cards).toEqual([]);
    expect(saves()).toHaveLength(1);
    const meal = savedMeal()!;
    expect(meal.mealType).toBe("breakfast");
    expect(meal.items[0]).toMatchObject({ calories: 300, nutritionSource: "description_estimate" });
    expect(JSON.stringify([typed.text, typed.artifacts, saves()[0].modelResult])).not.toMatch(/photo/i);
  });
});

describe("PRD-01.06 the hold follows the photo's numbers through the 20 rows the model is given", () => {
  // The reply's text reaches the route as it streams, which is what the route saves.
  const say = (text: string) => mocks.providerStream.mockReturnValueOnce({
    on: vi.fn((event: string, listener: (delta: string) => void) => { if (event === "text") listener(text); }),
    finalMessage: vi.fn(async () => ({ stop_reason: "end_turn", usage: USAGE, content: [{ type: "text", text }] })),
  });
  async function turn(content: string, extra: Record<string, unknown> = {}) {
    mocks.history.mockResolvedValue(saved());
    return post({ messages: [{ role: "user", content, ...extra }] });
  }
  async function chat(times: number) {
    for (let index = 0; index < times; index += 1) { say("Sure."); await turn("thanks"); }
  }
  const plate = { name: "log_custom_meal", input: { name: "Chicken and rice", kcal: 650, protein: 45, carbs: 70, fat: 15, meal_slot: "lunch", macros_source: "photo_estimate" } };
  const chicken = { name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } };

  it("a reply that restates the photo's numbers keeps the hold after the image row has left the window", async () => {
    say("Chicken and rice.");
    await turn("what is on this plate?", { attachments: [PHOTO] });
    await chat(4);
    say("From your photo: chicken and rice, about 650 calories, 45 g protein, 70 g carbs, 15 g fat.");
    await turn("what did my plate have again?");
    await chat(5);
    expect(saved().messages.some((message) => "image" in message)).toBe(false);
    expect(saved().messages.find((message) => message.content.startsWith("From your photo"))).toMatchObject({ role: "assistant" });

    modelCalls(plate);
    const diary = await turn("please put that plate in my diary");
    modelCalls(chicken);
    const alone = await turn("and the chicken on its own too");

    expect(saves()).toEqual([]);
    expect(diary.cards).toHaveLength(1);
    expect(alone.cards).toHaveLength(1);
  });

  it("with nothing from the photo left in the window the hold ends", async () => {
    say("Chicken and rice.");
    await turn("what is on this plate?", { attachments: [PHOTO] });
    await chat(10);

    modelCalls(chicken);
    const later = await turn("log 150 g chicken breast for lunch");
    expect(later.cards).toEqual([]);
    expect(savedMeal()!.items[0].nutritionSource).toBe("food_database");
  });

  it("a meal the model calls a photo estimate is held even when the member typed all four numbers", async () => {
    say("About 650 calories, 45 g protein, 70 g carbs, 15 g fat.");
    await turn("what is on this plate?", { attachments: [PHOTO] });
    modelCalls(plate);
    const logged = await turn("log it: 650 calories, 45g protein, 70g carbs, 15g fat");

    expect(saves()).toEqual([]);
    expect(logged.cards).toHaveLength(1);
  });

  it("the one save a photo allows is per photo: the same meal from two photos has two keys", () => {
    const meal = { id: "m", mealType: "lunch" as const, name: "Plate", loggedAt: "", items: [{ id: "i", name: "Chicken", servings: 1, nutritionSource: "photo_estimate" as const, calories: 248, protein: 46, carbs: 0, fat: 5 }] };
    expect(photoMealUse("photo-1", meal)).toBe(photoMealUse("photo-1", { ...meal, id: "other", loggedAt: "later" }));
    expect(photoMealUse("photo-1", meal)).not.toBe(photoMealUse("photo-2", meal));
    expect(photoMealUse("photo-1", meal)).not.toBe(photoMealUse("photo-1", { ...meal, name: "Rice" }));
  });
});

describe("PRD-01.06 Yes and Cancel on one review card: exactly one takes effect", () => {
  async function card() {
    modelCalls({ name: "log_meal", input: { food_id: "chicken breast", portion: 150, meal_slot: "lunch" } });
    return (await post({ messages: [{ role: "user", content: "log this", attachments: [PHOTO] }] })).cards[0];
  }

  it("a Yes that read the card as unused after the Cancel committed saves nothing", async () => {
    const shown = await card();
    expect((await tap(shown, { mode: "cancel" })).text).toBe(PHOTO_REVIEW.cancelled);
    // The Yes passed its unused check before the Cancel committed.
    mocks.checkUnused.mockResolvedValue(undefined);
    const yes = await tap(shown);

    expect(saves()).toEqual([]);
    expect(yes.mutations).toEqual([]);
    expect(yes.text).toContain("the card was cancelled, so nothing was changed");
    expect(mocks.photoReview.mock.calls.map(([, kind, outcome]) => [kind, outcome])).toEqual([["cancel", "cancelled"], ["save", "used"]]);
  });

  it("a Cancel that found no save before the Yes committed is told the meal was saved, and records no cancel", async () => {
    const shown = await card();
    expect((await tap(shown)).text).toBe(PHOTO_REVIEW.saved);
    // The Cancel looked for the save's receipt before the Yes committed.
    mocks.staleReceipt = true;
    const cancel = await tap(shown, { mode: "cancel" });

    expect(cancel.text).toBe(PHOTO_REVIEW.cancelAfterSave);
    expect(saves()).toHaveLength(1);
    expect(mocks.photoReview.mock.calls.map(([, kind, outcome]) => [kind, outcome])).toEqual([["save", "saved"], ["cancel", "replayed"]]);
    expect(mocks.commitConfirmation).not.toHaveBeenCalled();
  });
});
