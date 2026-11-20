import { describe, expect, it, vi } from "vitest";
import { releaseEvidence } from "@/lib/release-observations";
import { dashboardAuthorized } from "../../tools/build-dashboard/lib/access";
import { fetchRawFile } from "../../tools/build-dashboard/lib/github";

const time = Date.parse("2026-11-20T12:00:00Z");
const probe = { id: "probe", checked_at: new Date(time).toISOString(), database_ok: true,
  provider_ok: true, failure_class: null, workflow_at: null };

describe("candidate probe freshness", () => {
  it("only counts current positive evidence and requires a separate completed workflow", () => {
    expect(releaseEvidence(null, time).provider).toBe("unknown");
    expect(releaseEvidence(probe, time)).toMatchObject({ database: "pass", provider: "pass", workflow: "unknown" });
    const completed = { ...probe, workflow_at: probe.checked_at };
    expect(releaseEvidence(completed, time).workflow).toBe("pass");
    for (const now of [time - 1, time + 2 * 60 * 60 * 1000]) {
      expect(releaseEvidence(completed, now)).toMatchObject({ database: "unknown", provider: "unknown", workflow: "unknown" });
    }
  });
});

describe("private dashboard", () => {
  it("requires a configured password, including if no repository token exists", () => {
    const header = "Basic " + Buffer.from("fuelwell:fixture:password").toString("base64");
    try {
      vi.stubEnv("DASHBOARD_PASSWORD", "");
      expect(dashboardAuthorized(header)).toBe(false);
      vi.stubEnv("DASHBOARD_PASSWORD", "fixture:password");
      expect(dashboardAuthorized(null)).toBe(false);
      expect(dashboardAuthorized(header)).toBe(true);
    } finally { vi.unstubAllEnvs(); }
  });

  it("reads a private file through the Contents API with server credentials", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("phase fixture"));
    try {
      vi.stubGlobal("fetch", fetcher);
      vi.stubEnv("GITHUB_TOKEN", "");
      expect(await fetchRawFile("docs/phase plan.md")).toBeNull();
      expect(fetcher).not.toHaveBeenCalled();
      vi.stubEnv("GITHUB_TOKEN", "fixture-token");
      expect(await fetchRawFile("docs/phase plan.md")).toBe("phase fixture");
      expect(fetcher).toHaveBeenCalledWith(
        expect.stringMatching(/^https:\/\/api\.github\.com\/repos\/.+\/contents\/docs\/phase%20plan\.md\?ref=/),
        expect.objectContaining({ redirect: "error", headers: expect.objectContaining({
          Accept: "application/vnd.github.raw+json", Authorization: "Bearer fixture-token",
        }) }),
      );
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });
});
