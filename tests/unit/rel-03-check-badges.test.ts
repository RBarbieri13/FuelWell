import { afterEach, describe, expect, it, vi } from "vitest";
import { CHECK_BADGE_LABEL, checkBadge, getLaunchPreflight, previewStatusLabel } from "@/lib/launch-preflight";
import { deriveLiveAreas, releaseEvidence, type ProbeObservation } from "@/lib/release-observations";

const provider = vi.hoisted(() => ({ configured: true }));
vi.mock("@/lib/coach/provider-client", () => ({
  resolveCoachProviderConfig: () => provider.configured ? { provider: "vercel_ai_gateway", credential: "fixture" } : null,
}));

const now = Date.parse("2026-12-03T12:00:00Z");
const row = (over: object = {}) => ({
  id: "p", checked_at: "2026-12-03T11:30:00Z", database_ok: true, provider_ok: true,
  failure_class: null, workflow_at: "2026-12-03T11:45:00Z", ...over,
}) as unknown as ProbeObservation;

const CARD_IDS = [
  "coach-provider", "supabase", "preview-mode", "rls-base", "profile-preferences-schema", "rls-coach",
  "rls-knowledge", "goal-context-schema", "fitness-grocery-schema", "body-log-schema",
  "server-authoritative-state-schema", "file-storage", "route-health",
];

/** Every card in its passing state: all configuration present, all tracked files found. */
function configuredCards() {
  provider.configured = true;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fixture-anon");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("FUELWELL_PREVIEW_MODE", "1");
  const checks = getLaunchPreflight().checks;
  expect(checks.map(check => check.id)).toEqual(CARD_IDS);
  expect(checks.map(check => check.state)).toEqual(CARD_IDS.map(() => "pass"));
  return checks;
}

const badges = (observation: ProbeObservation | null) => {
  const live = deriveLiveAreas(releaseEvidence(observation, now), true, now);
  return Object.fromEntries(configuredCards().map(check => [check.id, checkBadge(check, live)]));
};

afterEach(() => vi.unstubAllEnvs());

describe("REL-03.03 launch preflight card badges", () => {
  it.each([
    ["no evidence", null],
    ["configured only, with a probe that reached neither area", row({ database_ok: null, provider_ok: null, workflow_at: null })],
    ["stale evidence", row({ checked_at: "2026-12-03T08:00:00Z", workflow_at: "2026-12-03T08:05:00Z" })],
    ["evidence exactly at its expiry", row({ checked_at: "2026-12-03T10:00:00Z" })],
    ["a future timestamp", row({ checked_at: "2026-12-03T13:00:00Z", workflow_at: "2026-12-03T13:05:00Z" })],
    ["an unparseable timestamp", row({ checked_at: "yesterday-ish" })],
    ["malformed string results", row({ database_ok: "true", provider_ok: "true" })],
    ["malformed numeric results", row({ database_ok: 1, provider_ok: 1 })],
    ["a malformed row", [row()] as unknown as ProbeObservation],
    ["a fresh failed check", row({ database_ok: false, provider_ok: false })],
  ])("shows every configured card as configured, not ready, with %s", (_label, observation) => {
    expect(badges(observation)).toEqual(Object.fromEntries(CARD_IDS.map(id => [id, "configured"])));
  });

  it("shows ready only on the two cards a fresh live pass covers, and on no other card", () => {
    const result = badges(row());
    expect(result["coach-provider"]).toBe("verified");
    expect(result.supabase).toBe("verified");
    for (const id of CARD_IDS.slice(2)) expect(result[id]).toBe("configured");
  });

  it("ties each card to its own live area", () => {
    expect(badges(row({ provider_ok: false }))).toMatchObject({ supabase: "verified", "coach-provider": "configured" });
    expect(badges(row({ database_ok: false, provider_ok: null }))).toMatchObject({ supabase: "configured", "coach-provider": "configured" });
  });

  it("never lets a live pass cover a card that is missing or staged", () => {
    provider.configured = false;
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "");
    const live = deriveLiveAreas(releaseEvidence(row(), now), false, now);
    const result = Object.fromEntries(getLaunchPreflight().checks.map(check => [check.id, checkBadge(check, live)]));
    expect(result).toMatchObject({ "coach-provider": "needs-setup", supabase: "needs-setup", "preview-mode": "staged" });
  });

  it("words only the verified badge as ready", () => {
    expect(CHECK_BADGE_LABEL).toEqual({
      verified: "Ready",
      configured: "Configured, not verified",
      staged: "Staged",
      "needs-setup": "Needs setup",
    });
  });

  it("does not call the preview tile ready from configuration", () => {
    expect(previewStatusLabel(true)).toBe("Configured");
    expect(previewStatusLabel(false)).toBe("Review");
  });
});
