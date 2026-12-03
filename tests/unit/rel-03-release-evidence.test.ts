import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ rpc: vi.fn(), create: vi.fn(), latest: vi.fn(), createClient: vi.fn(), est: vi.fn(), update: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: m.rpc, from: () => m.from() }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: m.createClient }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("provider-health route (REL-03)", () => {
  const fresh = (over = {}) => ({ id: "p", checked_at: new Date().toISOString(), database_ok: true, provider_ok: true, failure_class: null, workflow_at: null, ...over });
  async function run(row: unknown, key: string | undefined) {
    vi.resetModules();
    vi.doMock("@/lib/release-observations", async (orig) => ({ ...(await orig<typeof import("@/lib/release-observations")>()), latestObservation: async () => row }));
    for (const k of ["AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN", "ANTHROPIC_API_KEY"]) vi.stubEnv(k, "");
    if (key) vi.stubEnv("AI_GATEWAY_API_KEY", key);
    const { GET } = await import("@/app/api/coach/provider-health/route");
    return await (await GET()).json();
  }
  it("config only is unverified, never healthy", async () => {
    expect(await run(null, "k")).toMatchObject({ state: "unverified", configured: true, healthy: false, lastSuccessAt: null });
  });
  it("no config is missing_config even with a fresh pass row", async () => {
    expect(await run(fresh(), undefined)).toMatchObject({ state: "missing_config", healthy: false });
  });
  it("fresh pass is healthy", async () => {
    expect(await run(fresh(), "k")).toMatchObject({ state: "healthy", healthy: true });
  });
  it("stale pass is unverified", async () => {
    const old = new Date(Date.now() - 3 * 3600_000).toISOString();
    expect(await run(fresh({ checked_at: old }), "k")).toMatchObject({ state: "unverified", healthy: false });
  });
  it("fresh fail is degraded", async () => {
    expect(await run(fresh({ provider_ok: false, failure_class: "billing_credit" }), "k")).toMatchObject({ state: "degraded", healthy: false, lastFailureClass: "billing_credit" });
  });
  it("body never carries the credential", async () => {
    const body = JSON.stringify(await run(fresh(), "super-secret-value"));
    expect(body).not.toContain("super-secret-value");
  });
});

describe("attestWorkflow (REL-03.06)", () => {
  async function attest(row: unknown, id = "p") {
    vi.resetModules();
    vi.stubEnv("AI_GATEWAY_API_KEY", "k"); vi.stubEnv("VERCEL_ENV", "production");
    const chain: Record<string, unknown> = { select: () => chain, match: () => chain, order: () => chain, limit: () => chain, maybeSingle: async () => ({ data: row, error: null }), update: (...a: unknown[]) => { m.update(...a); return chain; }, eq: () => chain, is: async () => ({ error: null }) };
    m.from.mockReturnValue(chain);
    vi.doMock("@/lib/release-manifest", () => ({ createReleaseManifest: () => ({ schemaVersion: 1, vercelDeploymentId: "d", gitSha: "s" }) }));
    const mod = await import("@/lib/release-observations");
    return mod.attestWorkflow(id);
  }
  beforeEach(() => m.update.mockReset());
  it("refuses stale, mismatched and missing evidence without writing", async () => {
    const old = new Date(Date.now() - 3 * 3600_000).toISOString();
    expect(await attest({ id: "p", checked_at: old, database_ok: true, provider_ok: true, failure_class: null, workflow_at: null })).toBeNull();
    expect(await attest({ id: "other", checked_at: new Date().toISOString(), database_ok: true, provider_ok: true, failure_class: null, workflow_at: null })).toBeNull();
    expect(await attest({ id: "p", checked_at: new Date().toISOString(), database_ok: true, provider_ok: false, failure_class: "auth", workflow_at: null })).toBeNull();
    expect(await attest({ id: "p", checked_at: new Date().toISOString(), database_ok: true, provider_ok: null, failure_class: null, workflow_at: null })).toBeNull();
    expect(await attest(null)).toBeNull();
    expect(m.update).not.toHaveBeenCalled();
  });
});

