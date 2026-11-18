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
  const operator = process.env.LAUNCH_PREFLIGHT_BILLING_USER_ID?.trim();
  if (!operator) return null;
  if (matchesInternalSecret(request.headers.get("x-launch-preflight-secret"), process.env.LAUNCH_PREFLIGHT_LIVE_SECRET)) {
    return operator;
  }

  const token = request.headers.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if (!token || !hasSupabaseConfig()) return null;
  try {
    const client = await createClient();
    const { data, error } = await client.auth.getUser(token);
    return !error && data.user?.id === operator ? operator : null;
  } catch {
    return null;
  }
}

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("live") === "1") {
    return Response.json({ error: "Use POST for a live preflight." }, {
      status: 405, headers: { ...headers, Allow: "POST" },
    });
  }
  const { generatedAt, version, previewReady } = getLaunchPreflight();
  return Response.json({ generatedAt, version, previewReady, productionReady: null }, { headers });
}

export async function POST(request: Request) {
  const billingUserId = await liveProbeOwner(request);
  if (!billingUserId) {
    return Response.json({ error: "Release operator authorization required." }, { status: 403, headers });
  }
  const preflight = getLaunchPreflight();
  const live = await getLiveLaunchPreflight({ billingUserId });
  return Response.json({
    ...preflight,
    ...live,
    productionReady: preflight.productionReady && live.liveReady,
  }, { headers });
}
