import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/.well-known/fuelwell-release/route";
import {
  createReleaseManifest,
  RELEASE_MANIFEST_SCHEMA_VERSION,
} from "@/lib/release-manifest";
import packageMetadata from "../../package.json";

const deployment = {
  VERCEL_GIT_COMMIT_SHA: "0123456789abcdef0123456789abcdef01234567",
  VERCEL_DEPLOYMENT_ID: "dpl_immutableCandidate123",
  VERCEL_URL: "fuelwell-a1b2c3.vercel.app",
  VERCEL_ENV: "preview",
};

beforeEach(() => {
  // Each fixture supplies its own provider metadata even inside a release CI job.
  for (const key of ["FUELWELL_RELEASE_GIT_SHA", "FLY_APP_NAME", "FLY_IMAGE_REF", ...Object.keys(deployment)]) {
    vi.stubEnv(key, "");
  }
  vi.stubEnv("FUELWELL_COMPILED_GIT_SHA", deployment.VERCEL_GIT_COMMIT_SHA);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("createReleaseManifest", () => {
  it("binds the package version to immutable Vercel provenance", () => {
    expect(createReleaseManifest(deployment)).toEqual({
      schemaVersion: RELEASE_MANIFEST_SCHEMA_VERSION,
      packageVersion: packageMetadata.version,
      gitSha: deployment.VERCEL_GIT_COMMIT_SHA,
      vercelDeploymentId: deployment.VERCEL_DEPLOYMENT_ID,
      deploymentUrl: `https://${deployment.VERCEL_URL}`,
      environment: deployment.VERCEL_ENV,
    });
  });

  it("accepts explicit immutable Git provenance for CLI release candidates", () => {
    const cliDeployment = {
      ...deployment,
      VERCEL_GIT_COMMIT_SHA: "",
      FUELWELL_RELEASE_GIT_SHA: deployment.VERCEL_GIT_COMMIT_SHA,
    };

    expect(createReleaseManifest(cliDeployment).gitSha).toBe(
      deployment.VERCEL_GIT_COMMIT_SHA,
    );
  });

  it.each(["VERCEL_DEPLOYMENT_ID", "VERCEL_URL", "VERCEL_ENV"])(
    "fails closed when %s is absent",
    (key) => {
      expect(() =>
        createReleaseManifest({ ...deployment, [key]: "" }),
      ).toThrow(key);
    },
  );

  it("requires build evidence even if runtime reports a valid SHA", () => {
    expect(() => createReleaseManifest(deployment, "")).toThrow(/verified build provenance/);
  });

  it("can use build evidence alone for a CLI candidate", () => {
    expect(createReleaseManifest({ ...deployment, VERCEL_GIT_COMMIT_SHA: "" }).gitSha)
      .toBe(deployment.VERCEL_GIT_COMMIT_SHA);
  });

  const fly = {
    FLY_APP_NAME: "fuelwell-website",
    FLY_IMAGE_REF: "registry.fly.io/fuelwell-website:deployment-01H9RK9EYO9PGNBYAKGXSHV0PH",
  };
  it("returns Fly image and app identities with a separate schema", () => {
    expect(createReleaseManifest(fly)).toEqual({
      schemaVersion: 2, provider: "fly", gitSha: deployment.VERCEL_GIT_COMMIT_SHA,
      packageVersion: packageMetadata.version, flyAppName: fly.FLY_APP_NAME,
      flyImageRef: fly.FLY_IMAGE_REF, appUrl: "https://fuelwell-website.fly.dev",
    });
    expect(createReleaseManifest({ ...fly, FLY_IMAGE_REF: `registry.fly.io/fuelwell-website@sha256:${"a".repeat(64)}` }).schemaVersion).toBe(2);
  });
  it.each([
    { ...fly, FLY_IMAGE_REF: "registry.fly.io/fuelwell-website:latest" },
    { ...fly, FLY_IMAGE_REF: "registry.fly.io/other@sha256:" + "a".repeat(64) },
    { ...fly, FLY_IMAGE_REF: "" },
    { ...fly, ...deployment },
  ])("rejects unverifiable Fly image provenance", (env) => {
    expect(() => createReleaseManifest(env)).toThrow();
  });

  it.each([
    ["VERCEL_GIT_COMMIT_SHA", "abc1234"],
    ["FUELWELL_RELEASE_GIT_SHA", "1".repeat(40)],
    ["VERCEL_DEPLOYMENT_ID", "latest"],
    ["VERCEL_URL", "https://fuelwell.example/path"],
    ["VERCEL_URL", "https://user@candidate.vercel.app"],
    ["VERCEL_URL", "candidate.vercel.app?alias=staging"],
    ["VERCEL_ENV", "development"],
  ])("rejects malformed or conflicting %s", (key, value) => {
    expect(() => createReleaseManifest({ ...deployment, [key]: value })).toThrow();
  });

  it("rejects non-HTTPS deployment URLs", () => {
    expect(() =>
      createReleaseManifest({ ...deployment, VERCEL_URL: "http://example.test" }),
    ).toThrow(/HTTPS/);
  });
});

describe("GET /.well-known/fuelwell-release", () => {
  it("returns current provenance without caching across alias promotion", async () => {
    for (const [key, value] of Object.entries(deployment)) {
      vi.stubEnv(key, value);
    }

    const response = GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual(createReleaseManifest(deployment));
  });

  it("returns a non-cacheable 503 when provenance is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const key of Object.keys(deployment)) {
      vi.stubEnv(key, "");
    }

    const response = GET();

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: "Release manifest is unavailable",
    });
  });
});
