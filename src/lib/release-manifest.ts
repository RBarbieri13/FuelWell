import packageMetadata from "../../package.json";

export const RELEASE_MANIFEST_SCHEMA_VERSION = 1;

type ReleaseManifest =
  | {
      schemaVersion: 1;
      packageVersion: string;
      gitSha: string;
      vercelDeploymentId: string;
      deploymentUrl: string;
      environment: string;
    }
  | {
      schemaVersion: 2;
      provider: "fly";
      packageVersion: string;
      gitSha: string;
      flyAppName: string;
      flyImageRef: string;
      appUrl: string;
    };

type ReleaseEnvironment = Readonly<Record<string, string | undefined>>;

function requireValue(environment: ReleaseEnvironment, key: string): string {
  const value = environment[key]?.trim();
  if (!value) {
    throw new Error(`Release manifest requires ${key}`);
  }
  return value;
}

function releaseGitSha(environment: ReleaseEnvironment, builtSha: string | undefined): string {
  if (!builtSha || !/^[0-9a-f]{40}$/.test(builtSha)) {
    throw new Error("Release manifest requires verified build provenance");
  }
  for (const reported of [environment.VERCEL_GIT_COMMIT_SHA, environment.FUELWELL_RELEASE_GIT_SHA]) {
    if (reported && reported !== builtSha) throw new Error("Release manifest Git SHAs disagree");
  }
  return builtSha;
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
  builtSha = process.env.FUELWELL_COMPILED_GIT_SHA,
): ReleaseManifest {
  const gitSha = releaseGitSha(environment, builtSha);
  if (environment.FLY_APP_NAME || environment.FLY_IMAGE_REF) {
    if (environment.VERCEL || environment.VERCEL_DEPLOYMENT_ID) {
      throw new Error("Release manifest provider metadata conflicts");
    }
    const app = requireValue(environment, "FLY_APP_NAME");
    const image = requireValue(environment, "FLY_IMAGE_REF");
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(app)) {
      throw new Error("Invalid FLY_APP_NAME");
    }
    const prefix = `registry.fly.io/${app}`;
    if (!image.startsWith(prefix) ||
        !/^(?::deployment-[a-z0-9]{26}(?:@sha256:[a-f0-9]{64})?|@sha256:[a-f0-9]{64})$/i.test(image.slice(prefix.length))) {
      throw new Error("FLY_IMAGE_REF must identify this app's deployment image");
    }
    return {
      schemaVersion: 2, provider: "fly", packageVersion: packageMetadata.version,
      gitSha, flyAppName: app, flyImageRef: image, appUrl: `https://${app}.fly.dev`,
    };
  }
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
