import { afterEach, describe, expect, it, vi } from "vitest";
import {
  coachChatPersistKey,
  createCoachIdentityController,
  createCoachTurnIdentityGuard,
  resolveCoachHistoryHydration,
  type CoachChatSession,
} from "@/lib/coach/client-store";
import { coachChatStorageKey, PREVIEW_COACH_CHAT_SCOPE } from "@/lib/coach/chat-storage";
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
  const sessions: CoachChatSession[] = [];
  const scopes: string[] = [];
  let currentScope = "";
  const fetched: string[] = [];
  const controller = createCoachIdentityController({
    guard,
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
