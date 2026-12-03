import type { User } from "@supabase/supabase-js";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type ApiIdentity =
  | { status: "authenticated"; supabase: ServerClient; user: User }
  | { status: "signed-out" }
  | { status: "unavailable" };

// Mirrors readAppIdentity for pages: only a missing session means signed out.
// Any other lookup failure is "unavailable", so a route never serves signed-out
// or local-data responses to an account whose identity it could not verify.
export async function readApiIdentity(): Promise<ApiIdentity> {
  if (!hasSupabaseConfig()) return { status: "signed-out" };
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (user) return { status: "authenticated", supabase, user };
    if (error && error.name !== "AuthSessionMissingError") return { status: "unavailable" };
    return { status: "signed-out" };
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
