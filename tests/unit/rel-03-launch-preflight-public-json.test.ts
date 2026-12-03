import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ latestObservation: vi.fn(), providerConfigured: true }));

// Same shape as the route's own test: the route may use nothing from this module but getLaunchPreflight.
vi.mock("@/lib/launch-preflight", () => ({
  getLaunchPreflight: () => ({ generatedAt: "2026-12-03T12:00:00.000Z", version: "1.4.0", previewReady: true, configurationReady: true, deploymentBinding: "verified", checks: [] }),
}));
vi.mock("@/lib/live-launch-preflight", () => ({ getLiveLaunchPreflight: vi.fn() }));
vi.mock("@/lib/release-observations", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/release-observations")>(),
  latestObservation: mocks.latestObservation,
}));
vi.mock("@/lib/coach/provider-client", () => ({
  resolveCoachProviderConfig: () => mocks.providerConfigured ? { provider: "vercel_ai_gateway", credential: "fixture-credential-value" } : null,
}));
vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const url = "https://fuelwell.test/api/launch-preflight";
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const observation = (over: object = {}) => ({
  id: "0b0e8f3e-6d0f-4c56-9a43-3f6a2d0c1b11", checked_at: minutesAgo(30), database_ok: true, provider_ok: true,
  failure_class: null, workflow_at: minutesAgo(10), ...over,
});

type PublicArea = { id: string; label: string; state: string; summary: string; checkedAt: string | null; expiresAt: string | null };

async function get(row: object | "unreadable" | null) {
  mocks.latestObservation.mockResolvedValue(row);
  const { GET } = await import("@/app/api/launch-preflight/route");
  const response = await GET(new Request(url));
  const text = await response.text();
  const body = JSON.parse(text) as { liveAreas: PublicArea[] };
  return { text, body, areas: Object.fromEntries(body.liveAreas.map(area => [area.id, area])) };
}

beforeEach(() => { mocks.providerConfigured = true; });
afterEach(() => { vi.resetModules(); vi.unstubAllEnvs(); });

describe("REL-03.05 public launch preflight JSON", () => {
  it("gives each live area its state, last check and expiry", async () => {
    const row = observation();
    const { areas } = await get(row);
    const expiresAt = new Date(Date.parse(row.checked_at) + 2 * 60 * 60 * 1000).toISOString();
    expect(Object.keys(areas)).toEqual(["database", "provider", "workflow"]);
    expect(areas.database).toMatchObject({ state: "verified", checkedAt: row.checked_at, expiresAt });
    expect(areas.provider).toMatchObject({ state: "verified", checkedAt: row.checked_at, expiresAt });
    expect(areas.workflow).toMatchObject({ state: "verified", checkedAt: row.workflow_at, expiresAt });
    expect(areas.database.summary).toMatch(/expected tables/i);
    expect(areas.provider.summary).toMatch(/reached the provider/i);
  });

  it("reports a failed area as failed and an unattested workflow as unknown", async () => {
    const { areas } = await get(observation({ provider_ok: false, failure_class: "auth", workflow_at: null }));
    expect(areas.database.state).toBe("verified");
    expect(areas.provider.state).toBe("failed");
    expect(areas.workflow).toMatchObject({ state: "unknown", checkedAt: null, expiresAt: null });
  });

  it("keeps the last check time on expired evidence and shows every area as unknown", async () => {
    const row = observation({ checked_at: minutesAgo(180), workflow_at: minutesAgo(170) });
    const { areas } = await get(row);
    for (const area of Object.values(areas)) expect(area.state).toBe("unknown");
    expect(areas.database.checkedAt).toBe(row.checked_at);
    expect(Date.parse(areas.database.expiresAt!)).toBeLessThan(Date.now());
  });

  it.each([
    ["no evidence", null],
    ["a future check time", observation({ checked_at: minutesAgo(-60), workflow_at: minutesAgo(-50) })],
    ["an unparseable check time", observation({ checked_at: "yesterday-ish" })],
    ["malformed results", observation({ checked_at: "not a time", database_ok: "true", provider_ok: 1 })],
  ])("gives unknown and no times for %s", async (_label, row) => {
    const { areas } = await get(row);
    for (const area of Object.values(areas)) {
      expect(area).toMatchObject({ state: "unknown", checkedAt: null, expiresAt: null });
    }
  });

  it("says the evidence could not be read, apart from never checked, and still shows every area as unknown", async () => {
    const { text, body, areas } = await get("unreadable");
    const evidence = (body as unknown as { evidence: { readable: boolean; checkedAt: string | null } }).evidence;
    expect(evidence).toMatchObject({ readable: false, checkedAt: null });
    for (const area of Object.values(areas)) {
      expect(area).toMatchObject({ state: "unknown", checkedAt: null, expiresAt: null });
      expect(area.summary).toMatch(/could not be read/i);
    }
    expect((await get(null)).body).toMatchObject({ evidence: { readable: true } });
    expect(text).not.toMatch(/configured|error|key|supabase|postgres/i);
  });

  it("never reads malformed results as verified", async () => {
    const { areas } = await get(observation({ database_ok: "true", provider_ok: "false" }));
    expect(areas.database.state).toBe("unknown");
    expect(areas.provider.state).toBe("unknown");
  });

  it("says the same thing with and without a provider credential", async () => {
    const withCredential = (await get(null)).text;
    vi.resetModules();
    mocks.providerConfigured = false;
    const withoutCredential = (await get(null)).text;
    expect(withoutCredential).toBe(withCredential);
    expect(withCredential).not.toMatch(/configured/i);
  });

  it("exposes only state, wording and times: no probe id, credential, host or account", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project-ref.supabase.test");
    vi.stubEnv("LAUNCH_PREFLIGHT_BILLING_USER_ID", "operator-account-id");
    vi.stubEnv("LAUNCH_PREFLIGHT_LIVE_SECRET", "release-secret-value");
    const row = observation();
    const { text, body } = await get(row);
    for (const area of body.liveAreas) {
      expect(Object.keys(area).sort()).toEqual(["checkedAt", "expiresAt", "id", "label", "state", "summary"]);
    }
    for (const hidden of [row.id, "fixture-credential-value", "project-ref", "operator-account-id", "release-secret-value", "vercel_ai_gateway"]) {
      expect(text).not.toContain(hidden);
    }
  });
});
