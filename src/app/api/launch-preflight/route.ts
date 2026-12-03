import { timingSafeEqual } from "node:crypto";
import { attestWorkflow, deriveLiveAreas, latestObservation, recordObservation, releaseEvidence } from "@/lib/release-observations";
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
  const { generatedAt, version, previewReady, deploymentBinding } = getLaunchPreflight();
  const evidence = releaseEvidence(await latestObservation());
  // Public: no configuration flag is passed, so the areas carry live state and times only.
  const liveAreas = deriveLiveAreas(evidence).areas;
  return Response.json({ generatedAt, version, previewReady, deploymentBinding, productionReady: null, evidence, liveAreas }, { headers });
}

export async function POST(request: Request) {
  const billingUserId = await liveProbeOwner(request);
  if (!billingUserId) {
    return Response.json({ error: "Release operator authorization required." }, { status: 403, headers });
  }
  const preflight = getLaunchPreflight();
  if (preflight.deploymentBinding !== "verified") {
    return Response.json({ error: "A verified deployment binding is required.", productionReady: false }, { status: 409, headers });
  }
  if (new URL(request.url).searchParams.get("workflow") === "passed") {
    const id = request.headers.get("x-fuelwell-probe-id");
    const observation = id && /^[a-f0-9-]{36}$/i.test(id) ? await attestWorkflow(id).catch(() => null) : null;
    if (!observation) return Response.json({ error: "A fresh, matching probe is required." }, { status: 409, headers });
    return Response.json({
      productionReady: preflight.configurationReady,
      evidence: releaseEvidence(observation),
    }, { headers });
  }
  const live = await getLiveLaunchPreflight({ billingUserId });
  try {
    const observation = await recordObservation(live);
    return Response.json({
      ...preflight, ...live, productionReady: false, probeId: observation.id, evidence: releaseEvidence(observation),
    }, { headers });
  } catch {
    return Response.json({ ...preflight, ...live, productionReady: false, error: "Release evidence could not be saved." },
      { status: 503, headers });
  }
}
