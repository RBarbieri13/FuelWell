import { timingSafeEqual } from "node:crypto";
import { getLaunchPreflight } from "@/lib/launch-preflight";
import { getLiveLaunchPreflight } from "@/lib/live-launch-preflight";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";

function matchesInternalSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided?.trim() || !expected?.trim()) return false;
  const left = Buffer.from(provided.trim(), "utf8");
  const right = Buffer.from(expected.trim(), "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

async function liveProbeOwner(request: Request): Promise<string | null> {
  if (matchesInternalSecret(
    request.headers.get("x-launch-preflight-secret"),
    process.env.LAUNCH_PREFLIGHT_LIVE_SECRET,
  )) {
    return process.env.LAUNCH_PREFLIGHT_BILLING_USER_ID?.trim() || null;
  }

  if (!hasSupabaseConfig()) return null;

  const authorization = request.headers.get("authorization");
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (accessToken && supabaseUrl && anonKey) {
    try {
      const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        const identity = await response.json();
        if (typeof identity?.id === "string" && identity.id) return identity.id;
      }
    } catch {
      // Fall through to the cookie-backed session check.
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id || null;
}

export async function GET(request: Request) {
  const preflight = getLaunchPreflight();
  const wantsLive = new URL(request.url).searchParams.get("live") === "1";
  if (!wantsLive) {
    return Response.json(preflight, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const billingUserId = await liveProbeOwner(request);
  if (!billingUserId) {
    return Response.json(
      { error: "Live launch preflight requires authentication or an internal release secret." },
      {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const live = await getLiveLaunchPreflight({ billingUserId });
  return Response.json(live ? { ...preflight, ...live } : preflight, {
    headers: { "Cache-Control": "no-store" },
  });
}
