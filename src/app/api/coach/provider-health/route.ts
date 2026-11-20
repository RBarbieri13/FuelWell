import { resolveCoachProviderConfig } from "@/lib/coach/provider-client";
import { latestObservation, releaseEvidence } from "@/lib/release-observations";

export async function GET() {
  const configured = Boolean(resolveCoachProviderConfig());
  const evidence = releaseEvidence(await latestObservation());
  const state = !configured ? "missing_config" : evidence.provider === "pass" ? "healthy"
    : evidence.provider === "fail" ? "degraded" : "unverified";
  return Response.json({
    state, configured, healthy: state === "healthy",
    lastSuccessAt: state === "healthy" ? evidence.checkedAt : null, lastFailureClass: evidence.lastFailureClass,
    checkedAt: evidence.checkedAt, expiresAt: evidence.expiresAt,
  }, { headers: { "Cache-Control": "no-store" } });
}
