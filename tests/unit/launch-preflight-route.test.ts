import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getLaunchPreflight: vi.fn(),
  getLiveLaunchPreflight: vi.fn(),
  hasSupabaseConfig: vi.fn(),
  latestObservation: vi.fn(), recordObservation: vi.fn(), attestWorkflow: vi.fn(),
  currentUser: null as { id: string } | null,
}));

vi.mock("@/lib/launch-preflight", () => ({
  getLaunchPreflight: mocks.getLaunchPreflight,
}));

vi.mock("@/lib/live-launch-preflight", () => ({
  getLiveLaunchPreflight: mocks.getLiveLaunchPreflight,
}));

vi.mock("@/lib/release-observations", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/release-observations")>(),
  latestObservation: mocks.latestObservation,
  recordObservation: mocks.recordObservation,
  attestWorkflow: mocks.attestWorkflow,
}));

vi.mock("@/lib/preview-session", () => ({
  hasSupabaseConfig: mocks.hasSupabaseConfig,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

beforeEach(() => {
  mocks.currentUser = null;
  mocks.latestObservation.mockResolvedValue(null);
  mocks.recordObservation.mockResolvedValue({ id: "test-probe", checked_at: new Date().toISOString(), database_ok: true, provider_ok: true, workflow_at: null });
  mocks.attestWorkflow.mockResolvedValue(null);
  mocks.getLaunchPreflight.mockReset();
  mocks.getLaunchPreflight.mockReturnValue({ previewReady: true, configurationReady: false, deploymentBinding: "verified", checks: [] });
  mocks.getLiveLaunchPreflight.mockReset();
  mocks.getLiveLaunchPreflight.mockResolvedValue({ liveReady: true, liveChecks: [] });
  mocks.hasSupabaseConfig.mockReset();
  mocks.hasSupabaseConfig.mockReturnValue(true);
  mocks.createClient.mockReset();
  mocks.createClient.mockResolvedValue({
    auth: { getUser: vi.fn(async () => ({ data: { user: mocks.currentUser } })) },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  vi.unstubAllEnvs();
});

const url = "https://fuelwell.test/api/launch-preflight";

describe("launch-preflight route", () => {
  it("keeps GET read-only, with no public configuration report", async () => {
    const { GET } = await import("@/app/api/launch-preflight/route");
    const result = await GET(new Request(url));
    expect(await result.json()).toMatchObject({ previewReady: true, productionReady: null, evidence: {provider: "unknown", workflow: "unknown"} });
    expect((await GET(new Request(url + "?live=1"))).status).toBe(405);
    expect(mocks.getLiveLaunchPreflight).not.toHaveBeenCalled();
  });

  it("stops before a paid probe when deployment binding is unverified", async () => {
    vi.stubEnv("LAUNCH_PREFLIGHT_LIVE_SECRET", "test-release-secret");
    vi.stubEnv("LAUNCH_PREFLIGHT_BILLING_USER_ID", "operator");
    mocks.getLaunchPreflight.mockReturnValue({ deploymentBinding: "unknown" });
    const { POST } = await import("@/app/api/launch-preflight/route");
    const result = await POST(new Request(url, { method: "POST", headers: { "x-launch-preflight-secret": "test-release-secret" } }));
    expect(result.status).toBe(409);
    expect(mocks.getLiveLaunchPreflight).not.toHaveBeenCalled();
  });

  it("rejects missing credentials and ordinary signed-in accounts", async () => {
    vi.stubEnv("LAUNCH_PREFLIGHT_BILLING_USER_ID", "operator");
    mocks.currentUser = { id: "ordinary-member" };
    const { POST } = await import("@/app/api/launch-preflight/route");
    expect((await POST(new Request(url, { method: "POST" }))).status).toBe(403);
    expect((await POST(new Request(url, { method: "POST", headers: { Authorization: "Bearer member" } }))).status).toBe(403);
    expect(mocks.getLiveLaunchPreflight).not.toHaveBeenCalled();
  });

  it("requires a matching fresh probe to attest the completed workflow", async () => {
    vi.stubEnv("LAUNCH_PREFLIGHT_LIVE_SECRET", "fixture");
    vi.stubEnv("LAUNCH_PREFLIGHT_BILLING_USER_ID", "operator");
    const { POST } = await import("@/app/api/launch-preflight/route");
    const response = await POST(new Request(url + "?workflow=passed", { method: "POST",
      headers: { "x-launch-preflight-secret": "fixture", "x-fuelwell-probe-id": crypto.randomUUID() },
    }));
    expect(response.status).toBe(409);
    expect(mocks.getLiveLaunchPreflight).not.toHaveBeenCalled();
  });

  it.each(["secret", "bearer"])("bills the configured operator with %s authentication", async (mode) => {
    vi.stubEnv("LAUNCH_PREFLIGHT_LIVE_SECRET", "test-release-secret");
    vi.stubEnv("LAUNCH_PREFLIGHT_BILLING_USER_ID", "operator");
    mocks.currentUser = { id: "operator" };
    const headers = new Headers();
    if (mode === "secret") headers.set("x-launch-preflight-secret", "test-release-secret");
    else headers.set("Authorization", "Bearer test-operator-token");
    const { POST } = await import("@/app/api/launch-preflight/route");
    const result = await POST(new Request(url, { method: "POST", headers }));
    expect(result.status).toBe(200);
    expect(mocks.getLiveLaunchPreflight).toHaveBeenCalledWith({ billingUserId: "operator" });
    expect((await result.json()).productionReady).toBe(false);
  });
});
