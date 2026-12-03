import { afterEach, describe, expect, it, vi } from "vitest";
import {
  coachChatPersistKey,
  createCoachChatTranscript,
  createCoachIdentityController,
  createCoachTurnIdentityGuard,
  EMPTY_COACH_CHAT_SESSION,
  resolveCoachHistoryHydration,
  type ChatItem,
  type CoachChatSession,
} from "@/lib/coach/client-store";
import {
  clearCoachChatForUser,
  coachChatStorageKey,
  getCoachChatScope,
  onCoachChatCleared,
  PREVIEW_COACH_CHAT_SCOPE,
  setCoachChatScope,
} from "@/lib/coach/chat-storage";
import { subscribeAuthenticatedUserIds } from "@/lib/preferences-sync";
import { todayIsoDate } from "@/lib/fuelwell-data";

type History = Parameters<typeof resolveCoachHistoryHydration>[0];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function historyFor(userId: string, texts: string[]): NonNullable<History> {
  return {
    signedIn: true,
    userId,
    conversationId: texts.length ? `conv-${userId}` : null,
    messages: texts.map((content) => ({ role: "user" as const, content, artifacts: [] })),
    hasMore: false,
    nextBefore: null,
  };
}

function installStorage() {
  const calls: string[] = [];
  const make = (name: string) => ({
    getItem: (key: string) => { calls.push(`${name}.get ${key}`); return null; },
    setItem: (key: string) => { calls.push(`${name}.set ${key}`); },
    removeItem: (key: string) => { calls.push(`${name}.remove ${key}`); },
  });
  vi.stubGlobal("window", { localStorage: make("local"), sessionStorage: make("session") });
  return calls;
}

// Drives the same controller the hook builds, with the auth stream the hook subscribes to.
function mount(fetchHistory: (userId: string | null, signal: AbortSignal) => Promise<History>) {
  const guard = createCoachTurnIdentityGuard();
  const transcript = createCoachChatTranscript(guard);
  const sessions: CoachChatSession[] = [];
  const scopes: string[] = [];
  let currentScope = "";
  const fetched: string[] = [];
  const controller = createCoachIdentityController({
    guard,
    transcript,
    fetchHistory: (signal) => {
      fetched.push(currentScope);
      return fetchHistory(currentScope, signal) as Promise<NonNullable<History>>;
    },
    onReset: () => {},
    onSession: (session) => { sessions.push(session); },
    setScope: (scope) => { currentScope = scope; scopes.push(scope); },
  });
  const listener: { current?: (event: string, session: { user: { id: string } } | null) => void } = {};
  subscribeAuthenticatedUserIds({
    auth: {
      getUser: () => new Promise(() => {}),
      onAuthStateChange: (callback) => {
        listener.current = callback;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  }, (userId) => { void controller.hydrateUser(userId); });
  const emit = (event: string, userId: string | null) =>
    listener.current?.(event, userId ? { user: { id: userId } } : null);
  const last = () => sessions[sessions.length - 1];
  const everything = () => JSON.stringify(sessions);
  return { emit, last, sessions, scopes, fetched, everything };
}

const flush = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };

afterEach(() => {
  vi.unstubAllGlobals();
  setCoachChatScope(PREVIEW_COACH_CHAT_SCOPE);
});

describe("SEC-09.03 account A, sign-out or expiry, account B", () => {
  it.each([
    ["sign-out", "SIGNED_OUT"],
    ["expired session", "TOKEN_REFRESHED"],
  ])("B starts empty after A had messages (%s) and touches no storage", async (_label, endEvent) => {
    const storage = installStorage();
    const app = mount(async (scope) => {
      if (scope === "user-a") return historyFor("user-a", ["A PRIVATE QUESTION"]);
      return historyFor("user-b", []);
    });

    app.emit("SIGNED_IN", "user-a");
    await flush();
    expect(app.last().items.map((item) => item.text)).toEqual(["A PRIVATE QUESTION"]);
    expect(app.last().hydrated).toBe(true);

    app.emit(endEvent, null);
    await flush();
    expect(app.last()).toMatchObject({ items: [], conversationId: undefined, hydrated: true, hasEarlier: false });

    const beforeB = app.sessions.length;
    app.emit("SIGNED_IN", "user-b");
    expect(app.sessions[beforeB]).toMatchObject({ items: [], conversationId: undefined, hydrated: false });
    await flush();
    expect(app.last()).toMatchObject({ items: [], conversationId: undefined, hydrated: true });
    expect(app.sessions.slice(beforeB).map((session) => JSON.stringify(session)).join()).not.toContain("A PRIVATE");
    expect(app.scopes).toEqual(["user-a", "signed-out", "user-b"]);
    expect(storage).toEqual([]);
  });

  it("B sees an error item, not A's text, when B's history read fails", async () => {
    const storage = installStorage();
    const app = mount(async (scope) => {
      if (scope === "user-a") return historyFor("user-a", ["A PRIVATE QUESTION"]);
      throw new Error("history unavailable");
    });
    app.emit("SIGNED_IN", "user-a");
    await flush();
    app.emit("SIGNED_OUT", null);
    app.emit("SIGNED_IN", "user-b");
    await flush();

    const finalItems = app.last().items;
    expect(finalItems).toHaveLength(1);
    expect(finalItems[0]).toMatchObject({ role: "assistant", error: true });
    expect(finalItems[0].text).not.toContain("A PRIVATE");
    expect(app.last().conversationId).toBeUndefined();
    expect(storage).toEqual([]);
  });

  it("drops A's history that resolves after B has signed in", async () => {
    installStorage();
    const slowA = deferred<History>();
    const app = mount((scope) => (scope === "user-a" ? slowA.promise : Promise.resolve(historyFor("user-b", []))));
    app.emit("SIGNED_IN", "user-a");
    await flush();
    app.emit("SIGNED_IN", "user-b");
    await flush();
    slowA.resolve(historyFor("user-a", ["A PRIVATE QUESTION"]));
    await flush();

    expect(app.everything()).not.toContain("A PRIVATE");
    expect(app.last()).toMatchObject({ items: [], hydrated: true });
  });

  it("refuses a history body that names a different owner than the signed-in user", async () => {
    installStorage();
    const app = mount(async () => historyFor("user-a", ["A PRIVATE QUESTION"]));
    app.emit("SIGNED_IN", "user-b");
    await flush();
    expect(app.everything()).not.toContain("A PRIVATE");
    expect(app.last().items[0]).toMatchObject({ error: true });
  });

  it("never selects a storage key for a signed-in or signed-out scope", () => {
    expect(coachChatPersistKey("user-a", true)).toBeNull();
    expect(coachChatPersistKey("user-b", true)).toBeNull();
    expect(coachChatPersistKey("signed-out", true)).toBeNull();
    expect(coachChatPersistKey(PREVIEW_COACH_CHAT_SCOPE, false)).toBeNull();
    expect(coachChatPersistKey(PREVIEW_COACH_CHAT_SCOPE, true)).toBe(coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE));
  });
});

describe("SEC-09.04 preview chat and signed-in chat stay apart", () => {
  const previewStored = {
    date: todayIsoDate(),
    conversationId: "preview-conv",
    items: [{ id: "p1", role: "user" as const, text: "PREVIEW SECRET", artifacts: [] }],
  };

  it("a signed-in account never sees preview messages, with a server history or without one", () => {
    const withHistory = resolveCoachHistoryHydration(historyFor("user-a", ["A PRIVATE"]), previewStored, "user-a");
    expect(JSON.stringify(withHistory)).not.toContain("PREVIEW SECRET");
    expect(withHistory.items.map((item) => item.text)).toEqual(["A PRIVATE"]);

    const failed = resolveCoachHistoryHydration(null, previewStored, "user-a");
    expect(JSON.stringify(failed)).not.toContain("PREVIEW SECRET");
    expect(failed.source).toBe("error");

    const empty = resolveCoachHistoryHydration(historyFor("user-a", []), previewStored, "user-a");
    expect(empty.items).toEqual([]);
  });

  it("preview hydration, which never receives a server history, shows only the stored preview chat", () => {
    const preview = resolveCoachHistoryHydration(null, previewStored, null);
    expect(preview).toMatchObject({ scope: PREVIEW_COACH_CHAT_SCOPE, source: "local" });
    expect(preview.items.map((item) => item.text)).toEqual(["PREVIEW SECRET"]);

    const noPreviewChat = resolveCoachHistoryHydration(null, null, null);
    expect(noPreviewChat.items).toEqual([]);
  });

  it("preview to account A and back: only the preview scope is written to the browser", async () => {
    const written = new Map<string, string>();
    const persist = (scope: string, hydrated: boolean, text: string) => {
      const key = coachChatPersistKey(scope, hydrated);
      if (key) written.set(key, text);
    };
    persist(PREVIEW_COACH_CHAT_SCOPE, true, "PREVIEW SECRET");
    persist("user-a", true, "A PRIVATE");
    persist("signed-out", true, "SIGNED OUT");
    persist(PREVIEW_COACH_CHAT_SCOPE, true, "PREVIEW SECRET");

    expect([...written.keys()]).toEqual([coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE)]);
    expect([...written.values()].join()).not.toContain("A PRIVATE");

    installStorage();
    const app = mount(async () => historyFor("user-a", ["A PRIVATE"]));
    app.emit("SIGNED_IN", "user-a");
    await flush();
    expect(app.everything()).not.toContain("PREVIEW SECRET");
  });
});

// The hook's turn and history writes, issued through the same transcript and
// guard with the identity captured when the request started.
function mountChat(histories: Record<string, string[]>) {
  const local = new Map<string, string>();
  const session = new Map<string, string>();
  const writes: string[] = [];
  const area = (name: string, map: Map<string, string>) => ({
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { writes.push(`${name} ${key}`); map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  });
  vi.stubGlobal("window", { localStorage: area("local", local), sessionStorage: area("session", session) });

  const guard = createCoachTurnIdentityGuard();
  const transcript = createCoachChatTranscript(guard);
  const resets: string[] = [];
  let user = "";
  const connect = () => createCoachIdentityController({
    guard,
    transcript,
    fetchHistory: async () => historyFor(user, histories[user] ?? []),
    onReset: () => { resets.push(guard.capture().scope); },
    setScope: setCoachChatScope,
  });
  let controller = connect();
  const auth = (userId: string | null) => { user = userId ?? ""; return controller.hydrateUser(userId); };

  let seq = 0;
  const item = (role: ChatItem["role"], text: string, streaming = false): ChatItem =>
    ({ id: `item-${++seq}`, role, text, artifacts: [], streaming });
  function startTurn(userText: string) {
    const identity = guard.capture();
    const request = new AbortController();
    guard.attach(identity, request);
    const sent = item("user", userText);
    const reply = item("assistant", "", true);
    transcript.write(identity, (current) => ({
      lastTurn: { userText, requestKey: "key", userItemId: sent.id, assistantItemId: reply.id },
      items: [...current.items, sent, reply],
    }));
    const patch = (change: (current: ChatItem) => Partial<ChatItem>) => transcript.write(identity, (current) => ({
      items: current.items.map((entry) => (entry.id === reply.id ? { ...entry, ...change(entry) } : entry)),
    }));
    return {
      request,
      chunk: (text: string) => patch((current) => ({ text: current.text + text })),
      artifact: (label: string) => patch((current) => ({ artifacts: [...current.artifacts, { id: label, type: label }] })),
      finish: (conversationId: string) => [
        transcript.write(identity, () => ({ conversationId })),
        patch(() => ({ streaming: false })),
      ],
      // loadEarlier and the archive-failure notice both add items instead of patching one.
      earlierPage: (texts: string[]) => transcript.write(identity, (current) => ({
        items: [...texts.map((text) => item("user", text)), ...current.items],
      })),
    };
  }

  return {
    guard, transcript, resets, auth, startTurn, writes,
    openPreview: (items: ChatItem[]) => controller.openLocal(PREVIEW_COACH_CHAT_SCOPE, { ...EMPTY_COACH_CHAT_SESSION, items, hydrated: true }),
    // What the hook's effect cleanup and re-run do when the app leaves preview mode.
    remount: () => { controller.dispose(); guard.invalidate(); controller = connect(); },
    memory: () => JSON.stringify(transcript.read()),
    stored: () => JSON.stringify([[...local], [...session]]),
    storedKeys: () => [...local.keys(), ...session.keys()],
  };
}

type Chat = ReturnType<typeof mountChat>;
type Turn = ReturnType<Chat["startTurn"]>;

async function accountAWithReplyInFlight() {
  const chat = mountChat({ "user-a": ["A HISTORY"], "user-b": ["B HISTORY"] });
  await chat.auth("user-a");
  const turn = chat.startTurn("A PRIVATE QUESTION");
  expect(turn.chunk("A PARTIAL ")).toBe(true);
  expect(chat.memory()).toContain("A PARTIAL");
  return { chat, turn };
}

function expectLateWritesDropped(chat: Chat, turn: Turn) {
  expect(turn.request.signal.aborted).toBe(true);
  expect(turn.chunk("A LATE CHUNK")).toBe(false);
  expect(turn.artifact("A LATE CARD")).toBe(false);
  expect(turn.finish("conv-a-late")).toEqual([false, false]);
  expect(turn.earlierPage(["A EARLIER PAGE"])).toBe(false);
  chat.transcript.persist();
  expect(chat.memory()).not.toMatch(/A (HISTORY|PRIVATE|PARTIAL|LATE|EARLIER)|conv-user-a|conv-a-late/);
  expect(chat.transcript.read().lastTurn).toBeNull();
}

describe("SEC-09.04 a reply still in flight when the identity changes", () => {
  it("sign-out: the cache clear drops account A at once and nothing reaches the preview key", async () => {
    const { chat, turn } = await accountAWithReplyInFlight();

    clearCoachChatForUser("user-a");
    expect(getCoachChatScope()).toBe("signed-out");
    expect(chat.transcript.read()).toMatchObject({ scope: "signed-out", items: [], conversationId: undefined });
    expectLateWritesDropped(chat, turn);

    await chat.auth(null);
    expectLateWritesDropped(chat, turn);
    expect(chat.writes).toEqual([]);
    expect(chat.stored()).not.toContain("A ");

    await chat.auth("user-b");
    expectLateWritesDropped(chat, turn);
    expect(chat.transcript.read().items.map((entry) => entry.text)).toEqual(["B HISTORY"]);
    expect(chat.writes).toEqual([]);
    expect(chat.resets).toEqual(["user-a", "signed-out", "user-b"]);
  });

  it("account A straight to account B: A's late reply reaches neither B's memory nor any key", async () => {
    const { chat, turn } = await accountAWithReplyInFlight();

    const signInB = chat.auth("user-b");
    expect(chat.transcript.read()).toMatchObject({ scope: "user-b", items: [], hydrated: false });
    expectLateWritesDropped(chat, turn);
    await signInB;

    expectLateWritesDropped(chat, turn);
    expect(chat.transcript.read()).toMatchObject({ scope: "user-b", conversationId: "conv-user-b", hydrated: true });
    expect(chat.transcript.read().items.map((entry) => entry.text)).toEqual(["B HISTORY"]);
    expect(chat.writes).toEqual([]);
    expect(chat.storedKeys()).toEqual([]);
  });

  it("session expiry mid-stream: no cache clear ran, the auth event alone drops account A", async () => {
    const { chat, turn } = await accountAWithReplyInFlight();

    await chat.auth(null);
    expect(chat.transcript.read()).toMatchObject({ scope: "signed-out", items: [], hydrated: true });
    expectLateWritesDropped(chat, turn);
    expect(chat.writes).toEqual([]);
    expect(chat.storedKeys()).toEqual([]);
  });

  it("preview reply in flight, then sign-in: it is not kept for the account or written under its key", async () => {
    const chat = mountChat({ "user-a": ["A HISTORY"] });
    chat.openPreview([]);
    const turn = chat.startTurn("PREVIEW QUESTION");
    turn.chunk("PREVIEW PARTIAL ");
    expect(chat.transcript.persist()).toBe(true);
    expect(chat.writes).toEqual([`session ${coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE)}`]);

    chat.remount();
    await chat.auth("user-a");
    expect(turn.request.signal.aborted).toBe(true);
    expect(turn.chunk("PREVIEW LATE CHUNK")).toBe(false);
    expect(turn.finish("conv-preview")).toEqual([false, false]);
    expect(turn.earlierPage(["PREVIEW EARLIER"])).toBe(false);

    expect(chat.transcript.read().items.map((entry) => entry.text)).toEqual(["A HISTORY"]);
    expect(chat.memory()).not.toContain("PREVIEW");
    expect(chat.transcript.persist()).toBe(false);
    expect(chat.storedKeys()).toEqual([coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE)]);
    expect(chat.stored()).not.toContain("A HISTORY");
    expect(chat.stored()).not.toContain("PREVIEW LATE");
  });

  it("the browser write follows the scope that owns the items, not the module scope", async () => {
    const { chat } = await accountAWithReplyInFlight();
    // The state the old sign-out left behind: module scope on preview, account A's chat still held.
    setCoachChatScope(PREVIEW_COACH_CHAT_SCOPE);
    expect(chat.transcript.persist()).toBe(false);
    expect(chat.writes).toEqual([]);
  });

  it("a write for the current scope is refused while the transcript still belongs to the previous one", async () => {
    const { chat } = await accountAWithReplyInFlight();
    chat.guard.changeScope("user-b");
    const asB = chat.guard.capture();
    expect(chat.transcript.write(asB, (current) => ({ items: [...current.items] }))).toBe(false);
    expect(chat.transcript.persist()).toBe(false);
  });
});

describe("SEC-09.04 clearing an account's Coach cache", () => {
  it("leaves the account before storage is touched and never lands on the preview scope", () => {
    const order: string[] = [];
    vi.stubGlobal("window", {
      localStorage: { removeItem: (key: string) => { order.push(`remove ${key}`); } },
      sessionStorage: { removeItem: (key: string) => { order.push(`remove ${key}`); } },
    });
    const stopFailing = onCoachChatCleared(() => { throw new Error("listener failed"); });
    const stop = onCoachChatCleared((userId) => { order.push(`left ${userId} scope ${getCoachChatScope()}`); });

    setCoachChatScope("user-a");
    clearCoachChatForUser("user-a");
    expect(order).toEqual(["left user-a scope signed-out", `remove ${coachChatStorageKey("user-a")}`]);

    setCoachChatScope("user-b");
    clearCoachChatForUser("user-a");
    expect(getCoachChatScope()).toBe("user-b");

    stop();
    stopFailing();
    order.length = 0;
    clearCoachChatForUser("user-b");
    expect(order).toEqual([`remove ${coachChatStorageKey("user-b")}`]);
  });
});
