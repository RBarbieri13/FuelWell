import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasSupabaseConfig, isPreviewHost } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";

export const resolveAppIdentity = cache(async () => {
  if (hasSupabaseConfig()) {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (user) return { mode: "authenticated", supabase, user } as const;
    if (error && error.name !== "AuthSessionMissingError") throw error;
  }
  if (isPreviewHost((await headers()).get("host"))) return { mode: "preview" } as const;
  redirect("/login");
});
