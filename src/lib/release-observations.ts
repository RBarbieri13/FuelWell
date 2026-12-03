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

/** Evidence that exists but could not be read: a query error, no client, no credential or no manifest. */
export type ObservationRead = ProbeObservation | null | "unreadable";

export type ReleaseEvidence = ReturnType<typeof releaseEvidence>;

export function releaseEvidence(read: ObservationRead, now = Date.now()) {
  const row = read === "unreadable" ? null : read;
  const checked = Date.parse(row?.checked_at ?? "");
  const fresh = Number.isFinite(checked) && checked <= now && now - checked < freshnessMs;
  const workflowTime = Date.parse(row?.workflow_at ?? "");
  // The workflow vouches for a passing probe only; a later attestation of a failed one is not evidence.
  const workflowPassed = fresh && row?.database_ok === true && row?.provider_ok === true
    && workflowTime >= checked && workflowTime <= now;
  // Only a real boolean is evidence: a malformed value such as the string "false" stays unknown.
  const status = (value: unknown) => value === true ? "pass" : value === false ? "fail" : "unknown";
  return {
    readable: read !== "unreadable",
    checkedAt: row?.checked_at ?? null,
    expiresAt: Number.isFinite(checked) ? new Date(checked + freshnessMs).toISOString() : null,
    database: fresh ? status(row?.database_ok) : "unknown",
    provider: fresh ? status(row?.provider_ok) : "unknown",
    lastFailureClass: fresh && row?.provider_ok === false ? row.failure_class : null,
    workflow: workflowPassed ? "pass" : "unknown",
    workflowCheckedAt: row?.workflow_at ?? null,
  };
}

export type LiveAreaState = "verified" | "failed" | "unknown";

export type LiveArea = {
  id: "database" | "provider" | "workflow";
  label: string;
  state: LiveAreaState;
  /** Provider only, and only when the caller says: a credential is present, which says nothing about health. */
  configured?: boolean;
  summary: string;
  checkedAt: string | null;
  expiresAt: string | null;
};

export type LiveAreas = {
  readable: boolean;
  /** A check time was stored but the evidence rejects it, so none is shown. */
  checkTimeInvalid: boolean;
  checkedAt: string | null;
  expiresAt: string | null;
  expired: boolean;
  areas: LiveArea[];
};

const evidenceState = (value: ReleaseEvidence["database"]): LiveAreaState =>
  value === "pass" ? "verified" : value === "fail" ? "failed" : "unknown";

/**
 * Configuration alone never reads as healthy: only a fresh live observation does.
 * Leave providerConfigured out for a public reader, so the result says nothing about configuration.
 */
export function deriveLiveAreas(evidence: ReleaseEvidence, providerConfigured?: boolean, now = Date.now()): LiveAreas {
  const provider = evidenceState(evidence.provider);
  const checked = Date.parse(evidence.checkedAt ?? "");
  // A future or unparseable time is not a last check, so no area repeats it.
  const probe = Number.isFinite(checked) && checked <= now
    ? { checkedAt: evidence.checkedAt, expiresAt: evidence.expiresAt }
    : { checkedAt: null, expiresAt: null };
  const attested = Date.parse(evidence.workflowCheckedAt ?? "");
  const attestation = evidence.workflow === "pass" && probe.checkedAt && attested >= checked && attested <= now
    ? { checkedAt: evidence.workflowCheckedAt, expiresAt: evidence.expiresAt }
    : { checkedAt: null, expiresAt: null };
  const expires = Date.parse(probe.expiresAt ?? "");
  const unreadable = evidence.readable ? null : "Live evidence could not be read. Treat as unknown.";
  return {
    readable: evidence.readable,
    checkTimeInvalid: evidence.checkedAt !== null && probe.checkedAt === null,
    ...probe,
    expired: Number.isFinite(expires) && expires <= now,
    areas: [
      {
        id: "database",
        label: "Deployed database",
        state: evidenceState(evidence.database),
        summary: unreadable ?? {
          verified: "A live check found the expected tables.",
          failed: "The latest live check could not confirm the expected tables.",
          unknown: "No current live check. Treat as unknown.",
        }[evidenceState(evidence.database)],
        ...probe,
      },
      {
        id: "provider",
        label: "Coach provider",
        state: provider,
        ...(providerConfigured === undefined ? {} : { configured: providerConfigured }),
        summary: unreadable ?? (provider === "verified" ? "A live check reached the provider."
          : provider === "failed" ? "The latest live check could not reach the provider."
          : providerConfigured === undefined ? "No current live check. Treat as unknown."
          : providerConfigured ? "Configured, not verified. No current live check."
          : "Not configured and no current live check."),
        ...probe,
      },
      {
        id: "workflow",
        label: "Release workflow",
        state: evidenceState(evidence.workflow),
        summary: unreadable ?? (evidence.workflow === "pass" ? "The release workflow attested this check."
          : "The release workflow has not attested a current check."),
        ...attestation,
      },
    ],
  };
}

export async function latestObservation(): Promise<ObservationRead> {
  try {
    const { data, error } = await createCoachServiceClient().from("release_probe_observations")
      .select(columns).match(scope()).order("checked_at", { ascending: false }).limit(1).maybeSingle();
    return error ? "unreadable" : data;
  } catch {
    return "unreadable";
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
  if (latest === "unreadable" || latest?.id !== id || evidence.database !== "pass" || evidence.provider !== "pass") return null;
  const { error } = await createCoachServiceClient().from("release_probe_observations")
    .update({ workflow_at: new Date().toISOString() }).eq("id", id).match(scope()).is("workflow_at", null);
  if (error) return null;
  const confirmed = await latestObservation();
  return confirmed !== "unreadable" && confirmed?.id === id && releaseEvidence(confirmed).workflow === "pass" ? confirmed : null;
}
