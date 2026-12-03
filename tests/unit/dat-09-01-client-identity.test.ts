import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => { throw new Error("pass a source in unit tests"); } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { classifyIdentityLookupFailure } from "@/lib/api-identity";
import {
  classifyClientLookupFailure,
  confirmSessionOwner,
  readClientIdentity,
  subscribeAuthenticatedUserIds,
} from "@/lib/client-identity";
import { subscribeAuthenticatedUserIds as fromPreferencesSync } from "@/lib/preferences-sync";

type Session = { user: { id: string } } | null;
type Lookup = { data: { user: { id: string } | null }; error?: unknown };

const authError = (name: string, status?: number, code?: string) =>
  Object.assign(new Error(name), { name, status, code });

const SESSION_MISSING = authError("AuthSessionMissingError", 400);
const FAILURES: [string, unknown][] = [
  ["a network failure", authError("AuthRetryableFetchError", 0)],
  ["an auth server 500", authError("AuthApiError", 500)],
  ["a rate limit", authError("AuthApiError", 429)],
  ["a refused token", authError("AuthApiError", 403, "bad_jwt")],
  ["an unreadable answer", authError("AuthUnknownError")],
  ["a plain error", new Error("boom")],
  ["a string", "boom"],
];

const found = (userId: string): Lookup => ({ data: { user: { id: userId } }, error: null });
const failed = (error: unknown): Lookup => ({ data: { user: null }, error });

// The auth client as the store sees it: one lookup and one event stream.
function authClient(lookup: () => Promise<Lookup>) {
  const getUser = vi.fn(lookup);
  const unsubscribe = vi.fn();
  let listener: ((event: string, session: Session) => void) | undefined;
  return {
    source: {
      auth: {
        getUser,
        onAuthStateChange: (callback: (event: string, session: Session) => void) => {
          listener = callback;
          return { data: { subscription: { unsubscribe } } };
        },
      },
    },
    getUser,
    unsubscribe,
    emit: (event: string, userId: string | null) => listener?.(event, userId ? { user: { id: userId } } : null),
  };
}

function watch(client: ReturnType<typeof authClient>) {
  const seen: (string | null)[] = [];
  const unavailable = vi.fn();
  const stop = subscribeAuthenticatedUserIds(client.source, (userId) => seen.push(userId), unavailable);
  return { seen, stop, unavailable };
}

const flush = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };

describe("DAT-09.01 client identity: one lookup rule", () => {
  it("reads a verified user, a missing session and a failed lookup as three different things", async () => {
    expect(await readClientIdentity({ auth: { getUser: async () => found("user-a") } })).toEqual({ status: "authenticated", userId: "user-a" });
    expect(await readClientIdentity({ auth: { getUser: async () => failed(SESSION_MISSING) } })).toEqual({ status: "signed-out" });
    expect(await readClientIdentity({ auth: { getUser: async () => failed(null) } })).toEqual({ status: "signed-out" });
  });

  it.each(FAILURES)("reads %s as unavailable, never as signed out", async (_label, error) => {
    expect(await readClientIdentity({ auth: { getUser: async () => failed(error) } })).toEqual({ status: "unavailable" });
    expect(await readClientIdentity({ auth: { getUser: async () => { throw error; } } })).toEqual({ status: "unavailable" });
  });

  // The browser rule may be stricter than the server rule, never looser.
  it("never says signed out where the server rule would not", () => {
    const samples = [null, undefined, SESSION_MISSING, authError("AuthInvalidJwtError"), authError("AuthApiError", 401), ...FAILURES.map(([, error]) => error)];
    for (const error of samples) {
      if (classifyClientLookupFailure(error) === "signed-out") {
        expect(classifyIdentityLookupFailure(error), String(error)).toBe("signed-out");
      }
    }
    expect(classifyClientLookupFailure(SESSION_MISSING)).toBe("signed-out");
  });

  it("is the same subscription the stores import from preferences-sync", () => {
    expect(fromPreferencesSync).toBe(subscribeAuthenticatedUserIds);
  });
});

describe("DAT-09.01 client identity: checking the owner before a write", () => {
  it("allows the write only for the account that opened the form", async () => {
    const source = { auth: { getUser: async () => found("user-a") } };
    expect(await confirmSessionOwner("user-a", source)).toEqual({ ok: true, userId: "user-a" });
    expect(await confirmSessionOwner("user-b", source)).toEqual({ ok: false, reason: "changed" });
    expect(await confirmSessionOwner(null, source)).toEqual({ ok: false, reason: "changed" });
  });

  it("answers signed-out for a missing session and unavailable for a failed lookup", async () => {
    expect(await confirmSessionOwner("user-a", { auth: { getUser: async () => failed(SESSION_MISSING) } })).toEqual({ ok: false, reason: "signed-out" });
    for (const [, error] of FAILURES) {
      expect(await confirmSessionOwner("user-a", { auth: { getUser: async () => failed(error) } })).toEqual({ ok: false, reason: "unavailable" });
    }
  });
});

describe("DAT-09.01 client identity: what the stores are told", () => {
  it.each(FAILURES)("tells the stores nothing when the first lookup fails with %s", async (_label, error) => {
    const returned = authClient(async () => failed(error));
    const thrown = authClient(async () => { throw error; });
    const first = watch(returned);
    const second = watch(thrown);
    await flush();
    expect(first.seen).toEqual([]);
    expect(second.seen).toEqual([]);
  });

  it("tells the stores the user is signed out only when there is no session", async () => {
    const client = authClient(async () => failed(SESSION_MISSING));
    const { seen } = watch(client);
    await flush();
    expect(seen).toEqual([null]);
  });

  it.each(FAILURES)("reports %s as unavailable once, and only to the caller that asked", async (_label, error) => {
    const client = authClient(async () => failed(error));
    const { seen, unavailable } = watch(client);
    const quiet: (string | null)[] = [];
    subscribeAuthenticatedUserIds(client.source, (userId) => quiet.push(userId));
    await flush();
    expect(unavailable).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([]);
    expect(quiet).toEqual([]);
  });

  it("does not look twice when the auth client also reports it could not load its session", async () => {
    const client = authClient(async () => failed(authError("AuthRetryableFetchError", 0)));
    const { seen, unavailable } = watch(client);
    client.emit("INITIAL_SESSION", null);
    await flush();
    expect(client.getUser).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([]);
    expect(unavailable).toHaveBeenCalledTimes(1);
  });

  it("publishes the account as soon as a later auth event confirms it", async () => {
    const client = authClient(async () => failed(authError("AuthRetryableFetchError", 0)));
    const { seen, unavailable } = watch(client);
    client.emit("INITIAL_SESSION", null);
    await flush();
    client.emit("TOKEN_REFRESHED", "user-a");
    expect(seen).toEqual(["user-a"]);

    // A failed check after that is not news: the account is already known.
    client.emit("INITIAL_SESSION", null);
    await flush();
    expect(client.getUser).toHaveBeenCalledTimes(2);
    expect(seen).toEqual(["user-a"]);
    expect(unavailable).toHaveBeenCalledTimes(1);
  });

  it("signs the stores out when the auth client has no session at all", async () => {
    const client = authClient(async () => failed(SESSION_MISSING));
    const { seen, unavailable } = watch(client);
    client.emit("INITIAL_SESSION", null);
    await flush();
    expect(seen).toEqual([null]);
    expect(unavailable).not.toHaveBeenCalled();
  });

  it("still takes an explicit sign-out and an ended session at their word", () => {
    const client = authClient(() => new Promise(() => {}));
    const { seen } = watch(client);
    client.emit("SIGNED_IN", "user-a");
    client.emit("SIGNED_OUT", null);
    client.emit("SIGNED_IN", "user-a");
    client.emit("TOKEN_REFRESHED", null);
    expect(seen).toEqual(["user-a", null, "user-a", null]);
  });

  it("follows an account switch and stops when unsubscribed", async () => {
    const client = authClient(async () => found("user-a"));
    const { seen, stop } = watch(client);
    client.emit("INITIAL_SESSION", "user-a");
    client.emit("SIGNED_IN", "user-b");
    client.emit("TOKEN_REFRESHED", "user-b");
    await flush();
    expect(seen).toEqual(["user-a", "user-b"]);

    stop();
    client.emit("SIGNED_IN", "user-c");
    expect(client.unsubscribe).toHaveBeenCalledOnce();
    expect(seen).toEqual(["user-a", "user-b"]);
  });

  it.each([
    ["no session", failed(SESSION_MISSING)],
    ["a failure", failed(authError("AuthRetryableFetchError", 0))],
    ["another account", found("user-z")],
  ])("does not let a slow check that ends in %s overrule a later auth event", async (_label, lookup) => {
    let answer!: (lookup: Lookup) => void;
    const client = authClient(() => new Promise<Lookup>((resolve) => { answer = resolve; }));
    const { seen, unavailable } = watch(client);
    client.emit("INITIAL_SESSION", null);
    client.emit("SIGNED_IN", "user-b");
    answer(lookup);
    await flush();
    expect(seen).toEqual(["user-b"]);
    expect(unavailable).not.toHaveBeenCalled();
  });

  it("publishes the account a lookup confirms", async () => {
    const client = authClient(async () => found("user-a"));
    const { seen } = watch(client);
    await flush();
    expect(client.getUser).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(["user-a"]);
  });
});
