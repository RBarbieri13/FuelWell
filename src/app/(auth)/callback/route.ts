import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNativeAuthNextPath } from "@/components/auth/native-oauth-bridge";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNativeAuthNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.session) {
      return NextResponse.redirect(new URL(next, origin));
    }
  }

  const retry = new URL("/login", origin);
  retry.searchParams.set("error", next === "/app/update-password" ? "recovery_failed" : "auth_failed");
  return NextResponse.redirect(retry);
}
