import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  client: vi.fn(),
  provider: vi.fn(),
  manifest: vi.fn(),
}));

vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: mocks.client }));
vi.mock("@/lib/coach/provider-client", () => ({ resolveCoachProviderConfig: mocks.provider }));
vi.mock("@/lib/release-manifest", () => ({ createReleaseManifest: mocks.manifest }));

import { latestObservation } from "@/lib/release-observations";

const row = {
  id: "0b0e8f3e-6d0f-4c56-9a43-3f6a2d0c1b11", checked_at: "2026-12-03T11:30:00Z", database_ok: true,
  provider_ok: true, failure_class: null, workflow_at: null,
};

function table(result: () => Promise<unknown>) {
  const builder = {
    select: () => builder, match: () => builder, order: () => builder, limit: () => builder,
    maybeSingle: result,
  };
  return { from: () => builder };
}

beforeEach(() => {
  mocks.provider.mockReturnValue({ provider: "vercel_ai_gateway" });
  mocks.manifest.mockReturnValue({ schemaVersion: 1, vercelDeploymentId: "dpl_fixture", gitSha: "abc" });
  mocks.client.mockReturnValue(table(async () => ({ data: row, error: null })));
});
afterEach(() => vi.clearAllMocks());

describe("REL-03.05 a failed evidence read is not a missing check", () => {
  it("returns the stored row, or null when nothing was ever recorded", async () => {
    expect(await latestObservation()).toEqual(row);
    mocks.client.mockReturnValue(table(async () => ({ data: null, error: null })));
    expect(await latestObservation()).toBeNull();
  });

  it.each([
    ["a query error", () => mocks.client.mockReturnValue(table(async () => ({ data: null, error: { message: "relation does not exist" } })))],
    ["a rejected query", () => mocks.client.mockReturnValue(table(async () => { throw new Error("connect ECONNREFUSED db.internal:5432"); }))],
    ["a client that cannot be built", () => mocks.client.mockImplementation(() => { throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing"); })],
    ["a missing provider credential", () => mocks.provider.mockReturnValue(null)],
    ["an unbound release manifest", () => mocks.manifest.mockImplementation(() => { throw new Error("FUELWELL_RELEASE_SHA is missing"); })],
  ])("reports %s as unreadable", async (_label, arrange) => {
    arrange();
    expect(await latestObservation()).toBe("unreadable");
  });
});
