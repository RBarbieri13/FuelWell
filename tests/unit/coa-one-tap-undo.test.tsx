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

import { PreviewIdentityProvider } from "@/components/auth/preview-identity";
import { useCoachChat } from "@/lib/coach/client-store";
import { PREVIEW_COACH_CHAT_SCOPE, setCoachChatScope } from "@/lib/coach/chat-storage";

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

async function openChat() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
  const turns = server();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <PreviewIdentityProvider scope={null}>{children}</PreviewIdentityProvider>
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
  it("confirms a card's Undo in one tap through the signed confirm path", async () => {
    const { turns, chat } = await openChat();
    act(() => chat.result.current.handleCardAction({ kind: "invoke_tool", name: "undo_last_action", input: {} }));
    await settle();
    expect(turns).toHaveLength(1);
    expect(turns[0].body.confirmedTool).toMatchObject({ name: "undo_last_action", mode: "propose" });

    await answer(turns[0], [UNDO_CONFIRM]);

    expect(turns).toHaveLength(2);
    expect(turns[1].body.confirmedTool).toEqual({ name: "undo_last_action", input: {}, token: "signed-undo-token" });
    expect(chat.result.current.items.some((item) => item.confirm)).toBe(false);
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
