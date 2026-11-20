import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasSupabaseConfig, isPreviewHost } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";

export const readAppIdentity = cache(async () => {
  if (hasSupabaseConfig()) {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (user) return { mode: "authenticated", supabase, user } as const;
    if (error && error.name !== "AuthSessionMissingError") throw error;
  }
  if (isPreviewHost((await headers()).get("host"))) return { mode: "preview" } as const;
  return { mode: "anonymous" } as const;
});

export async function resolveAppIdentity() {
  const identity = await readAppIdentity();
  if (identity.mode === "anonymous") redirect("/login");
  return identity;
}
