// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: "user-a" as string | null }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: auth.user ? { id: auth.user } : null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
    },
  }),
}));

const dayLog = vi.hoisted(() => ({ removed: [] as string[] }));
vi.mock("@/lib/use-day-log", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/use-day-log")>();
  return {
    ...actual,
    removeMeal: (mealId: string) => {
      dayLog.removed.push(mealId);
      return actual.removeMeal(mealId);
    },
  };
});

import { PreviewIdentityProvider } from "@/components/auth/preview-identity";
import { useCoachChat } from "@/lib/coach/client-store";
import { coachChatStorageKey, PREVIEW_COACH_CHAT_SCOPE, setCoachChatScope } from "@/lib/coach/chat-storage";
import { todayIsoDate } from "@/lib/fuelwell-data";

const encoder = new TextEncoder();
const sse = (event: object) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`);

type Turn = { push: (event: object) => void; close: () => void; body: Record<string, unknown> };

function server() {
  const turns: Turn[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("/api/coach/history") && (init?.method ?? "GET") === "GET") {
      return Response.json({ signedIn: true, userId: auth.user, conversationId: null, messages: [], hasMore: false, nextBefore: null });
    }
    if (url === "/api/coach/turn") {
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      const body = new ReadableStream<Uint8Array>({ start: (c) => { controller = c; } });
      turns.push({
        push: (event) => controller.enqueue(sse(event)),
        close: () => controller.close(),
        body: JSON.parse(String(init?.body ?? "{}")),
      });
      return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    return Response.json({ error: "not available in this test" }, { status: 503 });
  }));
  return turns;
}

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const UNDO_CONFIRM = {
  type: "confirm_required",
  toolName: "undo_last_action",
  input: {},
  prompt: "Undo logging Chicken sandwich?",
  token: "signed-undo-token",
};

const mealCard = (id: string, mealId: string) => ({
  id,
  type: "meal_logged",
  meal: { id: mealId, slot: "Lunch", name: `Meal ${mealId}`, macros: { calories: 400, protein: 30, carbs: 40, fat: 12 } },
  remaining: { calories: 1200, protein: 80 },
  undoable: true,
});

async function openChat(scope: string | null = null) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
  const turns = server();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <PreviewIdentityProvider scope={scope}>{children}</PreviewIdentityProvider>
  );
  const chat = renderHook(() => useCoachChat({ displayName: "Test" }), { wrapper });
  await settle();
  return { turns, chat };
}

async function answer(turn: Turn, events: object[]) {
  for (const event of events) turn.push(event);
  turn.push({ type: "turn_done", conversationId: "conv-user-a" });
  act(() => turn.close());
  await settle();
}

beforeEach(() => {
  auth.user = "user-a";
  dayLog.removed = [];
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  setCoachChatScope(PREVIEW_COACH_CHAT_SCOPE);
});

describe("COA-06 Undo on a card versus a typed undo", () => {
  async function chatWithTwoLoggedMeals() {
    const opened = await openChat();
    act(() => { void opened.chat.result.current.sendMessage("log my lunch and my snack"); });
    await settle();
    await answer(opened.turns[0], [
      { type: "artifact", artifact: mealCard("card-old", "meal-old") },
      { type: "artifact", artifact: mealCard("card-new", "meal-new") },
    ]);
    return opened;
  }

  it("offers Undo only on the newest undoable card and ignores a tap on an older one", async () => {
    const { turns, chat } = await chatWithTwoLoggedMeals();
    expect(chat.result.current.undoTargetId).toBe("card-new");

    act(() => chat.result.current.handleCardAction({ kind: "undo_card", artifactId: "card-old" }));
    await settle();
    expect(turns).toHaveLength(1);
  });

  it("sends the card's own target, confirms in one tap with no visible bubble, and marks that card undone", async () => {
    const { turns, chat } = await chatWithTwoLoggedMeals();
    act(() => chat.result.current.handleCardAction({ kind: "undo_card", artifactId: "card-new" }));
    await settle();
    expect(turns).toHaveLength(2);
    expect(turns[1].body.confirmedTool).toEqual({
      name: "undo_last_action",
      input: { target: { kind: "remove_meal", id: "meal-new" } },
      mode: "propose",
    });

    await answer(turns[1], [{ ...UNDO_CONFIRM, input: { target: { kind: "remove_meal", id: "meal-new" } } }]);
    expect(turns).toHaveLength(3);
    expect(turns[2].body.confirmedTool).toMatchObject({ name: "undo_last_action", token: "signed-undo-token" });

    await answer(turns[2], [{ type: "artifact", artifact: { id: "undo-1", type: "undo_confirm", label: "logging Meal meal-new" } }]);
    const items = chat.result.current.items;
    expect(items.filter((item) => !item.hidden)).toHaveLength(2);
    expect(items.some((item) => item.confirm)).toBe(false);
    const undone = items.flatMap((item) => item.artifacts).find((artifact) => artifact.id === "card-new");
    expect(undone?.undone).toBe(true);
    expect(chat.result.current.undoTargetId).toBeNull();
  });

  it("shows the server's refusal when the card is no longer the latest change", async () => {
    const { turns, chat } = await chatWithTwoLoggedMeals();
    act(() => chat.result.current.handleCardAction({ kind: "undo_card", artifactId: "card-new" }));
    await settle();
    await answer(turns[1], [{ type: "text_delta", text: "That card's change is no longer the latest one Coach made, so nothing was undone." }]);
    const visible = chat.result.current.items.filter((item) => !item.hidden);
    expect(visible.at(-1)?.text).toMatch(/no longer the latest/);
    expect(turns).toHaveLength(2);
  });

  it("undoes a card in sample mode against the sample store, with no turn and no chat bubble", async () => {
    sessionStorage.setItem(coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE), JSON.stringify({
      date: todayIsoDate(),
      items: [
        { id: "u1", role: "user", text: "log lunch", artifacts: [] },
        { id: "a1", role: "assistant", text: "Logged.", artifacts: [mealCard("card-sample", "meal-sample")] },
      ],
    }));
    const { turns, chat } = await openChat("preview");
    expect(chat.result.current.undoTargetId).toBe("card-sample");

    act(() => chat.result.current.handleCardAction({ kind: "undo_card", artifactId: "card-sample" }));
    await settle();

    expect(turns).toHaveLength(0);
    expect(dayLog.removed).toEqual(["meal-sample"]);
    expect(chat.result.current.items).toHaveLength(2);
    expect(chat.result.current.items[1].artifacts[0].undone).toBe(true);
    expect(chat.result.current.items.some((item) => /sign in/i.test(item.text))).toBe(false);
  });

  it("keeps the confirm card when the member types undo", async () => {
    const { turns, chat } = await openChat();
    act(() => { void chat.result.current.sendMessage("undo that"); });
    await settle();
    expect(turns).toHaveLength(1);
    expect(turns[0].body.confirmedTool).toBeUndefined();

    await answer(turns[0], [UNDO_CONFIRM]);

    expect(turns).toHaveLength(1);
    expect(chat.result.current.items.at(-1)?.confirm).toMatchObject({ toolName: "undo_last_action", token: "signed-undo-token" });
  });

  it("keeps the confirm card when a card asks for any other tool", async () => {
    const { turns, chat } = await openChat();
    act(() => chat.result.current.handleCardAction({ kind: "invoke_tool", name: "delete_meal", input: { meal_id: "m1" } }));
    await settle();

    await answer(turns[0], [{ ...UNDO_CONFIRM, toolName: "delete_meal", input: { meal_id: "m1" }, token: "signed-delete-token" }]);

    expect(turns).toHaveLength(1);
    expect(chat.result.current.items.at(-1)?.confirm).toMatchObject({ toolName: "delete_meal" });
  });
});

describe("COA-02 decision C: a change waiting for the member's OK", () => {
  const EDIT = { type: "confirm_required", toolName: "edit_meal", input: { meal_id: "m1", patch: { kcal: 780 } }, prompt: "Update lunch?", token: "edit-token" };
  const pendingOf = (items: { confirm?: unknown }[]) => items.filter((item) => item.confirm).map((item) => item.confirm);

  async function chatWithPendingEdit() {
    const opened = await openChat();
    act(() => { void opened.chat.result.current.sendMessage("make lunch 780"); });
    await settle();
    await answer(opened.turns[0], [EDIT]);
    expect(pendingOf(opened.chat.result.current.items)).toHaveLength(1);
    return opened;
  }

  it("stays pending when the member sends another message, including Ask Coach about this", async () => {
    const { turns, chat } = await chatWithPendingEdit();
    act(() => { void chat.result.current.sendMessage("Why does this change matter?"); });
    await settle();
    await answer(turns[1], [{ type: "text_delta", text: "It brings lunch in line with what you ate." }]);
    expect(pendingOf(chat.result.current.items)).toEqual([expect.objectContaining({ token: "edit-token" })]);
  });

  it("is replaced by a newer proposal, which says what it replaced", async () => {
    const { turns, chat } = await chatWithPendingEdit();
    act(() => { void chat.result.current.sendMessage("actually delete lunch"); });
    await settle();
    await answer(turns[1], [{ ...EDIT, toolName: "delete_meal", input: { meal_id: "m1" }, prompt: "Remove lunch?", token: "delete-token" }]);
    expect(pendingOf(chat.result.current.items)).toEqual([
      expect.objectContaining({ token: "delete-token", replaces: "Update lunch?" }),
    ]);
  });

  it("settles only through its own Yes or an explicit Dismiss", async () => {
    const { turns, chat } = await chatWithPendingEdit();
    act(() => chat.result.current.handleCardAction({ kind: "cancel_confirm", name: "edit_meal", input: EDIT.input, token: "edit-token" }));
    await settle();
    expect(turns[1].body.confirmedTool).toMatchObject({ token: "edit-token", mode: "cancel" });
    expect(pendingOf(chat.result.current.items)).toHaveLength(0);
    await answer(turns[1], [{ type: "text_delta", text: "Dismissed, nothing changed." }]);
    expect(chat.result.current.items.at(-1)?.text).toBe("Dismissed, nothing changed.");
  });
});
