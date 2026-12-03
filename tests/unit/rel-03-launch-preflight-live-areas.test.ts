import { describe, expect, it } from "vitest";
import { deriveLiveAreas } from "@/lib/launch-preflight";
import { releaseEvidence, type ProbeObservation } from "@/lib/release-observations";

const now = Date.parse("2026-12-03T12:00:00Z");
const row = (over: Partial<ProbeObservation> = {}): ProbeObservation => ({
  id: "p", checked_at: "2026-12-03T11:30:00Z", database_ok: true, provider_ok: true,
  failure_class: null, workflow_at: null, ...over,
});
const areas = (value: ProbeObservation | null, configured: boolean) =>
  Object.fromEntries(deriveLiveAreas(releaseEvidence(value, now), configured, now).areas.map(a => [a.id, a]));

describe("REL-03.03 and REL-03.05 launch preflight live areas", () => {
  it("shows unknown for every area when there is no evidence, even with a credential", () => {
    const result = deriveLiveAreas(releaseEvidence(null, now), true, now);
    expect(result).toMatchObject({ checkedAt: null, expiresAt: null, expired: false });
    expect(result.areas.map(a => a.state)).toEqual(["unknown", "unknown", "unknown"]);
  });

  it("reports a credential without a live observation as configured, not verified", () => {
    const provider = areas(null, true).provider;
    expect(provider).toMatchObject({ state: "unknown", configured: true });
    expect(provider.summary).toMatch(/configured, not verified/i);
    expect(provider.state).not.toBe("verified");
  });

  it("says plainly when nothing is configured and nothing was observed", () => {
    expect(areas(null, false).provider).toMatchObject({ state: "unknown", configured: false });
    expect(areas(null, false).provider.summary).toMatch(/not configured/i);
  });

  it("verifies each area from fresh evidence and keeps the check and expiry times", () => {
    const result = deriveLiveAreas(releaseEvidence(row({ workflow_at: "2026-12-03T11:45:00Z" }), now), true, now);
    expect(result.areas.map(a => a.state)).toEqual(["verified", "verified", "verified"]);
    expect(result.checkedAt).toBe("2026-12-03T11:30:00Z");
    expect(result.expiresAt).toBe("2026-12-03T13:30:00.000Z");
    expect(result.expired).toBe(false);
  });

  it("does not count a workflow attestation without a passing probe", () => {
    expect(areas(row({ provider_ok: null }), true).workflow.state).toBe("unknown");
  });

  it("shows stale evidence as unknown, expired, and keeps when it was last checked", () => {
    const result = deriveLiveAreas(releaseEvidence(row({ checked_at: "2026-12-03T08:00:00Z" }), now), true, now);
    expect(result.areas.map(a => a.state)).toEqual(["unknown", "unknown", "unknown"]);
    expect(result.checkedAt).toBe("2026-12-03T08:00:00Z");
    expect(result.expired).toBe(true);
  });

  it("shows a fresh failed provider as failed", () => {
    expect(areas(row({ provider_ok: false, failure_class: "auth" }), true).provider.state).toBe("failed");
  });

  it("does not let a credential turn missing evidence into health", () => {
    expect(areas(row({ provider_ok: null }), true).provider).toMatchObject({ state: "unknown", configured: true });
  });
});
