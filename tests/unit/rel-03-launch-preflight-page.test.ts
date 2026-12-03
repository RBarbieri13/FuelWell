import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ latestObservation: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("@/lib/release-observations", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/release-observations")>(),
  latestObservation: mocks.latestObservation,
}));
vi.mock("@/lib/coach/provider-client", () => ({
  resolveCoachProviderConfig: () => ({ provider: "vercel_ai_gateway", credential: "fixture-credential-value" }),
}));

import LaunchPreflightPage from "@/app/app/launch-preflight/page";

const now = Date.parse("2026-12-03T12:00:00Z");
const observation = (over: object = {}) => ({
  id: "0b0e8f3e-6d0f-4c56-9a43-3f6a2d0c1b11", checked_at: "2026-12-03T11:30:00Z", database_ok: true,
  provider_ok: true, failure_class: null, workflow_at: null, ...over,
});

async function render(read: object | "unreadable" | null) {
  mocks.latestObservation.mockResolvedValue(read);
  const html = renderToStaticMarkup(await LaunchPreflightPage());
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

const liveChecks = (text: string) => text.slice(text.indexOf("Live checks"));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});
afterEach(() => vi.useRealTimers());

describe("REL-03.03 and REL-03.05 launch preflight page as rendered", () => {
  it("says no live check is on record when there is no evidence", async () => {
    const text = liveChecks(await render(null));
    expect(text).toContain("Last checked: Never. No live check on record.");
    expect(text).not.toMatch(/could not be read|invalid/i);
  });

  it("shows no card as Ready without live evidence, though passing checks exist", async () => {
    const html = await render(null);
    const checks = html.slice(0, html.indexOf("Live checks"));
    expect(checks).toMatch(/Configured, not verified/);
    expect(checks).not.toMatch(/\bReady\b/);
    expect(liveChecks(html)).toContain("No live check on record");
    expect(liveChecks(html)).not.toMatch(/Verified live/);
  });

  it("prints the last check and expiry of fresh evidence", async () => {
    expect(liveChecks(await render(observation()))).toContain("Last checked: 2026-12-03 11:30 UTC. Expires: 2026-12-03 13:30 UTC.");
  });

  it("says the evidence could not be read, not that nothing was checked", async () => {
    const text = liveChecks(await render("unreadable"));
    expect(text).toContain("Live evidence could not be read.");
    expect(text).not.toContain("No live check on record");
    expect(text).not.toMatch(/Verified live/);
  });

  it.each(["2026-12-03T13:00:00Z", "yesterday-ish"])("never prints a stored check time the evidence rejects (%s)", async (checked_at) => {
    const text = liveChecks(await render(observation({ checked_at })));
    expect(text).toContain("The stored check time is invalid.");
    expect(text).not.toMatch(/2026-12-03 13:00|2026-12-03 15:00|Last checked: Never/);
    expect(text).not.toMatch(/Verified live/);
  });
});
