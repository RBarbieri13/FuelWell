// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AuthCallback = (event: string, session: { user: { id: string } } | null) => void;

const auth = vi.hoisted(() => ({
  user: null as string | null,
  listeners: new Set<(event: string, session: { user: { id: string } } | null) => void>(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: auth.user ? { id: auth.user } : null }, error: null }),
      onAuthStateChange: (callback: AuthCallback) => {
        auth.listeners.add(callback);
        return { data: { subscription: { unsubscribe: () => auth.listeners.delete(callback) } } };
      },
      signOut: async () => ({ error: null }),
    },
  }),
}));

import { PreviewIdentityProvider } from "@/components/auth/preview-identity";
import { useCoachChat } from "@/lib/coach/client-store";
import {
  coachChatStorageKey,
  PREVIEW_COACH_CHAT_SCOPE,
  setCoachChatScope,
  SIGNED_OUT_COACH_CHAT_SCOPE,
} from "@/lib/coach/chat-storage";
import { clearUserScopedIdentityCaches } from "@/lib/profile-preferences";

const PREVIEW_KEY = coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE);
const SIGNED_OUT_KEY = coachChatStorageKey(SIGNED_OUT_COACH_CHAT_SCOPE);
const B_KEY = coachChatStorageKey("user-b");

const encoder = new TextEncoder();
const sse = (event: object) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`);

type Turn = { push: (event: object) => void; close: () => void; body: string };

function server(histories: Record<string, string[]>) {
  const turns: Turn[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/coach/history") && method === "GET") {
      const texts = auth.user ? histories[auth.user] ?? [] : [];
      return Response.json({
        signedIn: Boolean(auth.user),
        userId: auth.user,
        conversationId: auth.user && texts.length ? `conv-${auth.user}` : null,
        messages: texts.map((content) => ({ role: "user", content, artifacts: [] })),
        hasMore: false,
        nextBefore: null,
      });
    }
    if (url === "/api/coach/turn") {
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      const body = new ReadableStream<Uint8Array>({ start: (c) => { controller = c; } });
      turns.push({
        push: (event) => controller.enqueue(sse(event)),
        close: () => controller.close(),
        body: String(init?.body ?? ""),
      });
      return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    return Response.json({ error: "not available in this test" }, { status: 503 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { turns, fetchMock };
}

function emitAuth(event: string, userId: string | null) {
  auth.user = userId;
  for (const listener of [...auth.listeners]) listener(event, userId ? { user: { id: userId } } : null);
}

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

function renderChat(initialScope: string | null) {
  const identity = { scope: initialScope };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <PreviewIdentityProvider scope={identity.scope}>{children}</PreviewIdentityProvider>
  );
  const view = renderHook(() => useCoachChat({ displayName: "Test" }), { wrapper });
  return {
    ...view,
    texts: () => view.result.current.items.map((item) => item.text),
    shown: () => JSON.stringify(view.result.current.items),
    setScope(scope: string | null) {
      identity.scope = scope;
      view.rerender();
    },
  };
}

function storage(area: Storage) {
  const entries: Record<string, string> = {};
  for (let i = 0; i < area.length; i += 1) {
    const key = area.key(i)!;
    entries[key] = area.getItem(key)!;
  }
  return entries;
}
const allStored = () => JSON.stringify({ local: storage(localStorage), session: storage(sessionStorage) });
const storedKeys = () => [...Object.keys(storage(localStorage)), ...Object.keys(storage(sessionStorage))];
const readersKeys = () => [PREVIEW_KEY, SIGNED_OUT_KEY, B_KEY];

function expectNothingOfAStored() {
  expect(allStored()).not.toMatch(/A (HISTORY|PRIVATE|PARTIAL|LATE)/);
  for (const key of readersKeys()) {
    expect(localStorage.getItem(key)).toBeNull();
    expect(sessionStorage.getItem(key) ?? "").not.toMatch(/A (HISTORY|PRIVATE|PARTIAL|LATE)/);
  }
}

async function signInA(histories: Record<string, string[]> = { "user-a": ["A HISTORY"] }) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
  const api = server(histories);
  auth.user = "user-a";
  const chat = renderChat(null);
  await settle();
  return { api, chat };
}

beforeEach(() => {
  auth.user = null;
  auth.listeners.clear();
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  setCoachChatScope(PREVIEW_COACH_CHAT_SCOPE);
});

describe("SEC-09.03 useCoachChat: account A signs out on a shared browser", () => {
  it("a. after sign-out nothing of A is shown and nothing of A is stored where B or a visitor reads", async () => {
    const { api, chat } = await signInA();
    expect(chat.texts()).toEqual(["A HISTORY"]);

    act(() => { void chat.result.current.sendMessage("A PRIVATE QUESTION"); });
    await settle();
    api.turns[0].push({ type: "text_delta", text: "A PRIVATE ANSWER" });
    api.turns[0].push({ type: "turn_done", conversationId: "conv-user-a" });
    act(() => api.turns[0].close());
    await settle();
    expect(chat.texts()).toEqual(["A HISTORY", "A PRIVATE QUESTION", "A PRIVATE ANSWER"]);
    expect(api.turns[0].body).not.toContain("snapshot");

    act(() => clearUserScopedIdentityCaches("user-a"));
    expect(chat.result.current.items).toEqual([]);
    expect(chat.result.current.busy).toBe(false);

    act(() => emitAuth("SIGNED_OUT", null));
    await settle();
    expect(chat.result.current.items).toEqual([]);
    expect(chat.shown()).not.toContain("A ");
    expectNothingOfAStored();
  });

  it("c. B signs in after A on the same browser: B sees none of A and B's first message is stored only under B's scope, which is the server", async () => {
    const { api, chat } = await signInA({ "user-a": ["A HISTORY"], "user-b": [] });
    expect(chat.texts()).toEqual(["A HISTORY"]);

    act(() => clearUserScopedIdentityCaches("user-a"));
    act(() => emitAuth("SIGNED_OUT", null));
    await settle();
    act(() => emitAuth("SIGNED_IN", "user-b"));
    await settle();
    expect(chat.result.current.items).toEqual([]);

    act(() => { void chat.result.current.sendMessage("B FIRST MESSAGE"); });
    await settle();
    const turn = api.turns.at(-1)!;
    const request = api.fetchMock.mock.calls.find(([url]) => url === "/api/coach/turn")!;
    expect((request[1]?.headers as Record<string, string>)["x-fuelwell-expected-owner"]).toBe("user-b");
    expect(turn.body).toContain("B FIRST MESSAGE");
    expect(turn.body).not.toMatch(/A (HISTORY|PRIVATE)/);
    turn.push({ type: "text_delta", text: "B ANSWER" });
    turn.push({ type: "turn_done", conversationId: "conv-user-b" });
    act(() => turn.close());
    await settle();

    expect(chat.texts()).toEqual(["B FIRST MESSAGE", "B ANSWER"]);
    expect(chat.shown()).not.toMatch(/A (HISTORY|PRIVATE)/);
    expectNothingOfAStored();
    // Signed-in chat is server-authoritative: B's message is under no browser key, least of all the shared ones.
    expect(allStored()).not.toContain("B FIRST MESSAGE");
    expect(storedKeys().filter((key) => key.startsWith("fuelwell-coach-chat"))).toEqual([]);
  });
});

describe("SEC-09.04 useCoachChat: a reply in flight and the preview chat", () => {
  it("b. a reply still streaming for A when A signs out is not shown and not stored under any key", async () => {
    const { api, chat } = await signInA({ "user-a": ["A HISTORY"], "user-b": [] });

    act(() => { void chat.result.current.sendMessage("A PRIVATE QUESTION"); });
    await settle();
    const turn = api.turns[0];
    turn.push({ type: "text_delta", text: "A PARTIAL " });
    await settle();
    expect(chat.texts()).toEqual(["A HISTORY", "A PRIVATE QUESTION", "A PARTIAL "]);
    expect(chat.result.current.busy).toBe(true);

    // The user menu clears caches before supabase.auth.signOut() emits its event.
    act(() => clearUserScopedIdentityCaches("user-a"));
    turn.push({ type: "text_delta", text: "A LATE CHUNK" });
    turn.push({ type: "turn_done", conversationId: "conv-a-late" });
    act(() => turn.close());
    await settle();
    expect(chat.result.current.items).toEqual([]);
    expect(chat.result.current.busy).toBe(false);
    expectNothingOfAStored();

    act(() => emitAuth("SIGNED_OUT", null));
    await settle();
    expect(chat.result.current.items).toEqual([]);
    expectNothingOfAStored();

    act(() => emitAuth("SIGNED_IN", "user-b"));
    await settle();
    expect(chat.result.current.items).toEqual([]);
    expect(chat.shown()).not.toMatch(/A (HISTORY|PRIVATE|PARTIAL|LATE)/);
    expectNothingOfAStored();
  });

  it("d. a preview visitor's chat stays under the preview key and never appears for A after sign-in", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    const api = server({ "user-a": ["A HISTORY"] });
    const chat = renderChat("preview");
    await settle();
    expect(chat.result.current.items).toEqual([]);

    act(() => { void chat.result.current.sendMessage("PREVIEW SECRET"); });
    await settle();
    const turn = api.turns[0];
    expect(turn.body).toContain("snapshot");
    turn.push({ type: "text_delta", text: "PREVIEW ANSWER" });
    turn.push({ type: "turn_done" });
    act(() => turn.close());
    await settle();
    expect(chat.texts()).toEqual(["PREVIEW SECRET", "PREVIEW ANSWER"]);
    expect(sessionStorage.getItem(PREVIEW_KEY)).toContain("PREVIEW SECRET");
    expect(storedKeys().filter((key) => key.startsWith("fuelwell-coach-chat"))).toEqual([PREVIEW_KEY]);

    auth.user = "user-a";
    chat.setScope(null);
    await settle();
    expect(chat.texts()).toEqual(["A HISTORY"]);
    expect(chat.shown()).not.toContain("PREVIEW");

    act(() => { void chat.result.current.sendMessage("A PRIVATE QUESTION"); });
    await settle();
    const aTurn = api.turns.at(-1)!;
    expect(aTurn.body).not.toContain("PREVIEW");
    aTurn.push({ type: "text_delta", text: "A PRIVATE ANSWER" });
    aTurn.push({ type: "turn_done", conversationId: "conv-user-a" });
    act(() => aTurn.close());
    await settle();
    expect(chat.shown()).not.toContain("PREVIEW");

    expect(sessionStorage.getItem(PREVIEW_KEY)).toContain("PREVIEW SECRET");
    expect(sessionStorage.getItem(PREVIEW_KEY)).not.toMatch(/A (HISTORY|PRIVATE)/);
    expect(storedKeys().filter((key) => key.startsWith("fuelwell-coach-chat"))).toEqual([PREVIEW_KEY]);
  });
});
