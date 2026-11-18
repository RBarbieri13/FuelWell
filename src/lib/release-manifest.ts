import packageMetadata from "../../package.json";

export const RELEASE_MANIFEST_SCHEMA_VERSION = 1;

export interface ReleaseManifest {
  schemaVersion: number;
  packageVersion: string;
  gitSha: string;
  vercelDeploymentId: string;
  deploymentUrl: string;
  environment: string;
}

type ReleaseEnvironment = Readonly<Record<string, string | undefined>>;

function requireValue(environment: ReleaseEnvironment, key: string): string {
  const value = environment[key]?.trim();
  if (!value) {
    throw new Error(`Release manifest requires ${key}`);
  }
  return value;
}

function releaseGitSha(environment: ReleaseEnvironment): string {
  const providerSha = environment.VERCEL_GIT_COMMIT_SHA?.trim();
  const explicitSha = environment.FUELWELL_RELEASE_GIT_SHA?.trim();
  const sha = providerSha || explicitSha;
  if (!sha || !/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error(
      "Release manifest requires a full SHA in VERCEL_GIT_COMMIT_SHA or FUELWELL_RELEASE_GIT_SHA",
    );
  }
  if (providerSha && explicitSha && providerSha !== explicitSha) {
    throw new Error("Release manifest Git SHAs disagree");
  }
  return sha;
}

function deploymentUrl(value: string): string {
  const candidate = value.includes("://") ? value : `https://${value}`;
  // VERCEL_URL is the deployment's generated hostname, never a mutable alias
  // supplied by the incoming request. Reject extra URL components.
  const url = new URL(candidate);
  if (
    url.protocol !== "https:" ||
    !url.hostname.includes(".") ||
    url.port !== "" ||
    (candidate !== url.origin && candidate !== `${url.origin}/`)
  ) {
    throw new Error("Release manifest requires an HTTPS VERCEL_URL deployment origin");
  }
  return url.origin;
}

export function createReleaseManifest(
  environment: ReleaseEnvironment = process.env,
): ReleaseManifest {
  const gitSha = releaseGitSha(environment);
  const id = requireValue(environment, "VERCEL_DEPLOYMENT_ID");
  if (!/^dpl_[a-zA-Z0-9]+$/.test(id)) {
    throw new Error("Release manifest requires a valid VERCEL_DEPLOYMENT_ID");
  }
  const stage = requireValue(environment, "VERCEL_ENV");
  if (stage !== "preview" && stage !== "production") {
    throw new Error("Release manifest requires preview or production VERCEL_ENV");
  }

  return {
    schemaVersion: RELEASE_MANIFEST_SCHEMA_VERSION,
    packageVersion: packageMetadata.version,
    gitSha,
    vercelDeploymentId: id,
    deploymentUrl: deploymentUrl(requireValue(environment, "VERCEL_URL")),
    environment: stage,
  };
}
