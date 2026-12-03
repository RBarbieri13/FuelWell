import { describe, expect, it } from "vitest";
import { deriveLiveAreas, releaseEvidence, type ProbeObservation } from "@/lib/release-observations";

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
    for (const over of [
      { provider_ok: null },
      { provider_ok: false, failure_class: "auth" as const },
      { database_ok: false, provider_ok: false },
      { database_ok: false, provider_ok: null },
    ]) {
      const workflow = areas(row({ ...over, workflow_at: "2026-12-03T11:45:00Z" }), true).workflow;
      expect(workflow).toMatchObject({ state: "unknown", checkedAt: null, expiresAt: null });
      expect(releaseEvidence(row({ ...over, workflow_at: "2026-12-03T11:45:00Z" }), now).workflow).toBe("unknown");
    }
  });

  it("builds the overall last check from validated times and flags a stored time it rejects", () => {
    for (const checked_at of ["2026-12-03T13:00:00Z", "yesterday-ish", ""]) {
      const result = deriveLiveAreas(releaseEvidence(row({ checked_at }), now), true, now);
      expect(result).toMatchObject({ checkedAt: null, expiresAt: null, expired: false, checkTimeInvalid: true, readable: true });
    }
    expect(deriveLiveAreas(releaseEvidence(null, now), true, now)).toMatchObject({ checkTimeInvalid: false, readable: true });
    expect(deriveLiveAreas(releaseEvidence(row(), now), true, now)).toMatchObject({ checkedAt: "2026-12-03T11:30:00Z", checkTimeInvalid: false });
  });

  it("reports evidence that could not be read apart from evidence that does not exist, and still fails closed", () => {
    const evidence = releaseEvidence("unreadable", now);
    expect(evidence).toMatchObject({ readable: false, database: "unknown", provider: "unknown", workflow: "unknown", checkedAt: null });
    expect(releaseEvidence(null, now).readable).toBe(true);
    const result = deriveLiveAreas(evidence, true, now);
    expect(result).toMatchObject({ readable: false, checkedAt: null, expiresAt: null, checkTimeInvalid: false });
    for (const area of result.areas) {
      expect(area).toMatchObject({ state: "unknown", checkedAt: null, expiresAt: null });
      expect(area.summary).toMatch(/could not be read/i);
    }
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

  it.each([
    ["string booleans", { database_ok: "false", provider_ok: "false" }],
    ["truthy strings", { database_ok: "true", provider_ok: "yes" }],
    ["numbers", { database_ok: 1, provider_ok: 1 }],
    ["objects", { database_ok: {}, provider_ok: [] }],
  ])("never reads malformed evidence (%s) as verified", (_label, over) => {
    const result = areas(row(over as unknown as Partial<ProbeObservation>), true);
    expect(result.database.state).toBe("unknown");
    expect(result.provider.state).toBe("unknown");
  });

  it("gives each area its own last check and expiry, and none for a time the evidence rejects", () => {
    const fresh = areas(row({ workflow_at: "2026-12-03T11:45:00Z" }), true);
    expect(fresh.database).toMatchObject({ checkedAt: "2026-12-03T11:30:00Z", expiresAt: "2026-12-03T13:30:00.000Z" });
    expect(fresh.provider).toMatchObject({ checkedAt: "2026-12-03T11:30:00Z", expiresAt: "2026-12-03T13:30:00.000Z" });
    expect(fresh.workflow).toMatchObject({ checkedAt: "2026-12-03T11:45:00Z", expiresAt: "2026-12-03T13:30:00.000Z" });

    const stale = areas(row({ checked_at: "2026-12-03T08:00:00Z" }), true);
    expect(stale.database).toMatchObject({ state: "unknown", checkedAt: "2026-12-03T08:00:00Z", expiresAt: "2026-12-03T10:00:00.000Z" });
    expect(stale.workflow).toMatchObject({ checkedAt: null, expiresAt: null });

    for (const checked_at of ["2026-12-03T13:00:00Z", "yesterday-ish", ""]) {
      for (const area of Object.values(areas(row({ checked_at, workflow_at: "2026-12-03T11:45:00Z" }), true))) {
        expect(area).toMatchObject({ state: "unknown", checkedAt: null, expiresAt: null });
      }
    }
    expect(areas(null, true).database).toMatchObject({ checkedAt: null, expiresAt: null });
    expect(areas(row({ workflow_at: "2026-12-03T13:00:00Z" }), true).workflow).toMatchObject({ state: "unknown", checkedAt: null, expiresAt: null });
  });

  it("makes no statement about configuration when the caller does not say", () => {
    const withoutConfig = deriveLiveAreas(releaseEvidence(null, now), undefined, now).areas;
    expect(withoutConfig.every(area => !("configured" in area))).toBe(true);
    expect(JSON.stringify(withoutConfig)).not.toMatch(/configured/i);
  });
});
