import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isPreviewSuite, suites } from "../helpers/suites";
import suiteSetup from "../helpers/suite-setup";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("browser suite boundaries", () => {
  it("assigns every browser spec to an explicit suite", () => {
    const expected = readdirSync("tests").filter(file => file.endsWith(".spec.ts")).sort();
    const assigned = [...new Set(Object.values(suites).flat())].map(name => name + ".spec.ts").sort();
    expect(assigned).toEqual(expected);
  });

  it.each(["preview", "mock", "mobile"])("%s runs against a local review instance without accounts", async suite => {
    vi.stubEnv("FUELWELL_TEST_SUITE", suite);
    vi.stubEnv("FUELWELL_PLAYWRIGHT_BASE_URL", "");
    expect(isPreviewSuite(suite)).toBe(true);
    await expect(suiteSetup()).resolves.toBeUndefined();
    vi.stubEnv("FUELWELL_PLAYWRIGHT_BASE_URL", "https://review.invalid");
    await expect(suiteSetup()).rejects.toThrow("BLOCKED");
  });

  it.each(["staging", "live", "candidate"])("%s reports missing accounts as blocked", async suite => {
    vi.stubEnv("FUELWELL_TEST_SUITE", suite);
    vi.stubEnv("FUELWELL_UI_TEST_EMAIL", "");
    await expect(suiteSetup()).rejects.toThrow("BLOCKED");
  });

  it("uses the target's read-only capability for the paid suite", async () => {
    vi.stubEnv("FUELWELL_TEST_SUITE", "live");
    vi.stubEnv("FUELWELL_PLAYWRIGHT_BASE_URL", "https://staging.invalid");
    vi.stubEnv("FUELWELL_UI_TEST_EMAIL", "fixture@example.invalid");
    vi.stubEnv("FUELWELL_UI_TEST_PASSWORD", "fixture");
    const fetchHealth = vi.fn().mockResolvedValueOnce(Response.json({ configured: true }))
      .mockResolvedValueOnce(Response.json({ configured: false }));
    vi.stubGlobal("fetch", fetchHealth);
    await expect(suiteSetup()).resolves.toBeUndefined();
    expect(String(fetchHealth.mock.calls[0][0])).toBe("https://staging.invalid/api/coach/provider-health");
    await expect(suiteSetup()).rejects.toThrow("BLOCKED");
  });
});
