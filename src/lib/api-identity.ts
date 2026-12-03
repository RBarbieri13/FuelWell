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

type LookupClient = {
  auth: { getUser: () => Promise<{ data: { user: User | null }; error?: unknown }> };
};

// The one rule the proxy, pages and API routes share. Signed out means there is
// no session, or the auth server has ruled the session itself invalid, so
// retrying cannot help. Everything else, including every failure this list
// does not name, is "unavailable", so an outage is never answered with
// signed-out or local data and never ends a session.
export function classifyIdentityLookupFailure(error: unknown): "signed-out" | "unavailable" {
  if (error === null || error === undefined) return "signed-out";
  if (typeof error !== "object") return "unavailable";
  const { name, status } = error as { name?: unknown; status?: unknown };
  if (name === "AuthSessionMissingError" || name === "AuthInvalidJwtError") return "signed-out";
  if (name === "AuthApiError" && (status === 400 || status === 401 || status === 403)) return "signed-out";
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
    if (user) return { status: "authenticated", user };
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
