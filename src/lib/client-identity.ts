import { createClient } from "@/lib/supabase/client";

// The one place browser code asks the auth client who is signed in. It keeps
// a lookup that failed apart from a lookup that found no session:
// "unavailable" is never read as signed out, and never as signed in either,
// because the browser then has no token and its reads would come back empty.
// The account the server resolved for the page is a different thing: read it
// with useSessionOwner(), and compare the two with confirmSessionOwner().
export type ClientIdentity =
  | { status: "authenticated"; userId: string }
  | { status: "signed-out" }
  | { status: "unavailable" };

export type IdentityLookupSource = {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null }; error?: unknown }> };
};

export type IdentityEventSource = IdentityLookupSource & {
  auth: {
    onAuthStateChange: (
      callback: (event: string, session: { user: { id: string } } | null) => void,
    ) => { data: { subscription: { unsubscribe: () => void } } };
  };
};

export type SessionOwnerCheck =
  | { ok: true; userId: string }
  | { ok: false; reason: "unavailable" | "signed-out" | "changed" };

export const IDENTITY_UNCONFIRMED_NOTICE = "We could not confirm your account just now";
export const IDENTITY_UNAVAILABLE_MESSAGE = `${IDENTITY_UNCONFIRMED_NOTICE}, so nothing was saved. Try again.`;

// Narrower than classifyIdentityLookupFailure in api-identity.ts, which cannot
// be bundled for the browser. Here a session is over only when the auth client
// reports there is none. A token the auth server refuses stays "unavailable":
// the proxy rules on it, with the full rule, on the next request.
export function classifyClientLookupFailure(error: unknown): "signed-out" | "unavailable" {
  if (error === null || error === undefined) return "signed-out";
  if (typeof error === "object" && (error as { name?: unknown }).name === "AuthSessionMissingError") return "signed-out";
  return "unavailable";
}

export async function readClientIdentity(source: IdentityLookupSource = createClient()): Promise<ClientIdentity> {
  let failure: unknown;
  try {
    const { data: { user }, error } = await source.auth.getUser();
    if (user?.id) return { status: "authenticated", userId: user.id };
    failure = error;
  } catch (thrown) {
    failure = thrown ?? new Error("Identity lookup failed.");
  }
  return { status: classifyClientLookupFailure(failure) };
}

// The check before a write that goes straight from the browser to the
// database: the session must still belong to the account that opened the form.
export async function confirmSessionOwner(
  expectedOwner: string | null,
  source?: IdentityLookupSource,
): Promise<SessionOwnerCheck> {
  const identity = await readClientIdentity(source);
  if (identity.status !== "authenticated") return { ok: false, reason: identity.status };
  if (identity.userId !== expectedOwner) return { ok: false, reason: "changed" };
  return { ok: true, userId: identity.userId };
}

// onUserId hears only what the auth client is sure of: a user id, or null for
// signed out. When the first answer is "unavailable" it hears nothing, and
// onUnavailable runs so the caller can pause without showing a sign-in prompt.
// A later auth event still reaches onUserId.
export function subscribeAuthenticatedUserIds(
  source: IdentityEventSource,
  onUserId: (userId: string | null) => void,
  onUnavailable?: () => void,
) {
  let active = true;
  let eventsRuled = 0;
  let lookingSince: number | undefined;
  let lastUserId: string | null | undefined;
  const publish = (userId: string | null) => {
    if (!active || userId === lastUserId) return;
    lastUserId = userId;
    onUserId(userId);
  };
  // A lookup never speaks over a later auth event, and one already under way
  // for the current state is not repeated.
  const lookUp = () => {
    const startedAt = eventsRuled;
    if (lookingSince === startedAt) return;
    lookingSince = startedAt;
    void readClientIdentity(source).then((identity) => {
      if (lookingSince === startedAt) lookingSince = undefined;
      if (!active || startedAt !== eventsRuled) return;
      if (identity.status === "unavailable") {
        if (lastUserId === undefined) onUnavailable?.();
        return;
      }
      publish(identity.status === "authenticated" ? identity.userId : null);
    });
  };
  const { data: { subscription } } = source.auth.onAuthStateChange((event, session) => {
    if (!active) return;
    // auth-js also sends INITIAL_SESSION with no session when it could not
    // load one, for example when a token refresh failed. Only this event is
    // checked before it is believed.
    if (!session && event === "INITIAL_SESSION") {
      lookUp();
      return;
    }
    eventsRuled += 1;
    publish(session?.user.id ?? null);
  });
  lookUp();
  return () => {
    active = false;
    subscription.unsubscribe();
  };
}
