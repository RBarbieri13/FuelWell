import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { IDENTITY_UNAVAILABLE_HEADER, lookUpIdentity } from "@/lib/api-identity";
import { hasSupabaseConfig, isPreviewHost } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";

export const readAppIdentity = cache(async () => {
  const requestHeaders = await headers();
  if (hasSupabaseConfig()) {
    if (requestHeaders.has(IDENTITY_UNAVAILABLE_HEADER)) {
      throw new Error("Account identity is unavailable right now.");
    }
    const supabase = await createClient();
    const identity = await lookUpIdentity(supabase);
    if (identity.status === "authenticated") return { mode: "authenticated", supabase, user: identity.user } as const;
    if (identity.status === "unavailable") throw identity.error;
  }
  if (isPreviewHost(requestHeaders.get("host"))) return { mode: "preview" } as const;
  return { mode: "anonymous" } as const;
});

export async function resolveAppIdentity() {
  const identity = await readAppIdentity();
  if (identity.mode === "anonymous") redirect("/login");
  return identity;
}
