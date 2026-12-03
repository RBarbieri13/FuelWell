import type { User } from "@supabase/supabase-js";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type ApiIdentity =
  | { status: "authenticated"; supabase: ServerClient; user: User }
  | { status: "signed-out" }
  | { status: "unavailable" };

// Set by the proxy on the request it forwards to a page when it could not
// verify the session, so the page does not repeat a lookup that just failed.
export const IDENTITY_UNAVAILABLE_HEADER = "x-fuelwell-identity-unavailable";
// The header's value on the pages where a visitor signs in again. They render
// with no session at all instead of failing.
export const IDENTITY_UNAVAILABLE_SIGN_IN = "sign-in";

type LookupClient = {
  auth: { getUser: () => Promise<{ data: { user: User | null }; error?: unknown }> };
};

// The auth server's own verdicts on a session, as @supabase/auth-js reports
// them in AuthApiError.code. A 400, 401 or 403 without one of them, such as a
// gateway's answer to a wrong API key, says nothing about the session.
const SESSION_VERDICT_CODES = new Set([
  "bad_jwt", "session_not_found", "session_expired", "user_not_found", "user_banned",
  "refresh_token_not_found", "refresh_token_already_used",
]);

// The one rule the proxy, pages and API routes share. Signed out means there is
// no session, or the auth server has ruled the session itself invalid, so
// retrying cannot help. Everything else, including every failure this list
// does not name, is "unavailable", so an outage is never answered with
// signed-out or local data and never ends a session.
export function classifyIdentityLookupFailure(error: unknown): "signed-out" | "unavailable" {
  if (error === null || error === undefined) return "signed-out";
  if (typeof error !== "object") return "unavailable";
  const { name, code } = error as { name?: unknown; code?: unknown };
  if (name === "AuthSessionMissingError" || name === "AuthInvalidJwtError") return "signed-out";
  if (name === "AuthApiError" && typeof code === "string" && SESSION_VERDICT_CODES.has(code)) return "signed-out";
  return "unavailable";
}

export async function lookUpIdentity(client: LookupClient): Promise<
  | { status: "authenticated"; user: User }
  | { status: "signed-out" }
  | { status: "unavailable"; error: unknown }
> {
  let failure: unknown;
  try {
    const { data: { user }, error } = await client.auth.getUser();
    if (user) {
      // auth-js never returns a user together with an error, and a verified
      // user always has an id. Anything else is not a verified identity.
      if (!error && typeof user.id === "string" && user.id) return { status: "authenticated", user };
      return { status: "unavailable", error: error ?? new Error("Identity lookup returned no usable user.") };
    }
    failure = error;
  } catch (thrown) {
    failure = thrown ?? new Error("Identity lookup failed.");
  }
  return classifyIdentityLookupFailure(failure) === "signed-out"
    ? { status: "signed-out" }
    : { status: "unavailable", error: failure };
}

export async function readApiIdentity(): Promise<ApiIdentity> {
  if (!hasSupabaseConfig()) return { status: "signed-out" };
  try {
    const supabase = await createClient();
    const identity = await lookUpIdentity(supabase);
    if (identity.status === "authenticated") return { status: "authenticated", supabase, user: identity.user };
    return { status: identity.status };
  } catch {
    return { status: "unavailable" };
  }
}

// No `signedIn` key on purpose: clients read `signedIn: false` as "use local data".
export function identityUnavailable() {
  return Response.json(
    { error: "Account identity is unavailable right now. Try again shortly." },
    { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "5" } },
  );
}
