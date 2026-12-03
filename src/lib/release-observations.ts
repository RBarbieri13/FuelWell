import "server-only";
import { createCoachServiceClient } from "./coach/service-client";
import { resolveCoachProviderConfig } from "./coach/provider-client";
import { createReleaseManifest } from "./release-manifest";
import type { ProviderFailureClass } from "./coach/provider-health";
import type { LiveLaunchPreflight } from "./live-launch-preflight";

const freshnessMs = 2 * 60 * 60 * 1000;

export type ProbeObservation = {
  id: string;
  checked_at: string;
  database_ok: boolean;
  provider_ok: boolean | null;
  failure_class: ProviderFailureClass | null;
  workflow_at: string | null;
};

function scope() {
  const manifest = createReleaseManifest();
  const provider = resolveCoachProviderConfig();
  if (!provider) throw new Error("Provider configuration is missing.");
  const deploymentId = manifest.schemaVersion === 1 ? manifest.vercelDeploymentId : manifest.flyImageRef;
  return { deployment: `${deploymentId}/${manifest.gitSha}`, provider: provider.provider };
}

const columns = "id, checked_at, database_ok, provider_ok, failure_class, workflow_at";

export type ReleaseEvidence = ReturnType<typeof releaseEvidence>;

export function releaseEvidence(row: ProbeObservation | null, now = Date.now()) {
  const checked = Date.parse(row?.checked_at ?? "");
  const fresh = Number.isFinite(checked) && checked <= now && now - checked < freshnessMs;
  const workflowTime = Date.parse(row?.workflow_at ?? "");
  const workflowPassed = fresh && workflowTime >= checked && workflowTime <= now;
  const status = (value: boolean | null | undefined) => value == null ? "unknown" : value ? "pass" : "fail";
  return {
    checkedAt: row?.checked_at ?? null,
    expiresAt: Number.isFinite(checked) ? new Date(checked + freshnessMs).toISOString() : null,
    database: fresh ? status(row?.database_ok) : "unknown",
    provider: fresh ? status(row?.provider_ok) : "unknown",
    lastFailureClass: fresh && row?.provider_ok === false ? row.failure_class : null,
    workflow: workflowPassed ? "pass" : "unknown",
    workflowCheckedAt: row?.workflow_at ?? null,
  };
}

export async function latestObservation(): Promise<ProbeObservation | null> {
  try {
    const { data, error } = await createCoachServiceClient().from("release_probe_observations")
      .select(columns).match(scope()).order("checked_at", { ascending: false }).limit(1).maybeSingle();
    return error ? null : data;
  } catch {
    return null;
  }
}

export async function recordObservation(probe: LiveLaunchPreflight): Promise<ProbeObservation> {
  const schema = probe.liveChecks.filter(check => check.id.startsWith("live-table-"));
  const databaseOk = schema.length > 0 && schema.every(check => check.state === "pass");
  const provider = probe.liveChecks.find(check => check.id === "live-coach-provider");
  const { data, error } = await createCoachServiceClient().from("release_probe_observations").insert({
    ...scope(),
    database_ok: databaseOk,
    provider_ok: databaseOk && provider ? provider.state === "pass" : null,
    failure_class: provider?.failureClass ?? null,
  }).select(columns).single();
  if (!data || error) throw new Error("Release observation could not be recorded.");
  return data;
}

export async function attestWorkflow(id: string) {
  const latest = await latestObservation();
  const evidence = releaseEvidence(latest);
  if (latest?.id !== id || evidence.database !== "pass" || evidence.provider !== "pass") return null;
  const { error } = await createCoachServiceClient().from("release_probe_observations")
    .update({ workflow_at: new Date().toISOString() }).eq("id", id).match(scope()).is("workflow_at", null);
  if (error) return null;
  const confirmed = await latestObservation();
  return confirmed?.id === id && releaseEvidence(confirmed).workflow === "pass" ? confirmed : null;
}
