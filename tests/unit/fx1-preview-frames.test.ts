import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

// Re-audit B6: the Settings and Progress server frames follow the preview-kind cookie.
const cookieStore = { get: vi.fn() };
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieStore) }));
vi.mock("@/lib/app-identity", () => ({ resolveAppIdentity: async () => ({ mode: "preview" }) }));
vi.mock("@/lib/server-calendar-day", () => ({ serverCalendarDay: async () => ({ date: "2026-12-07", timeZone: "UTC" }) }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined }),
}));

const { default: SettingsPage } = await import("@/app/app/settings/page");
const { default: ProgressPage } = await import("@/app/app/progress/page");
const { SAMPLE_USER } = await import("@/lib/preview-session");
const { SAMPLE_TARGETS, DEFAULT_TARGETS } = await import("@/lib/fuelwell-data");

const SAMPLE_MARKERS = [SAMPLE_USER.displayName, "Shellfish", "1988-05-01", "180.8", String(SAMPLE_TARGETS.calories), SAMPLE_USER.email];
const props = (element: ReactElement) => JSON.stringify(element.props);

afterEach(() => cookieStore.get.mockReset());

describe("preview server frames follow the preview kind", () => {
  it("Settings gives a new preview user no sample person, target or answer", async () => {
    cookieStore.get.mockReturnValue({ value: "new-user" });
    const frame = props(await SettingsPage());
    for (const marker of SAMPLE_MARKERS) expect(frame).not.toContain(marker);
  });

  it("Settings still gives the default sample user the sample person", async () => {
    cookieStore.get.mockReturnValue(undefined);
    const frame = props(await SettingsPage());
    expect(frame).toContain(SAMPLE_USER.displayName);
    expect(frame).toContain(String(SAMPLE_TARGETS.calories));
  });

  it("Progress gives a new preview user no sample meal or target", async () => {
    cookieStore.get.mockReturnValue({ value: "new-user" });
    const element = await ProgressPage();
    const { meals, targets } = element.props as { meals: unknown[]; targets: unknown };
    expect(meals).toEqual([]);
    expect(targets).toEqual(DEFAULT_TARGETS);
  });

  it("Progress keeps the sample day for the default sample user", async () => {
    cookieStore.get.mockReturnValue(undefined);
    const element = await ProgressPage();
    const { meals, targets } = element.props as { meals: unknown[]; targets: unknown };
    expect(meals.length).toBeGreaterThan(0);
    expect(targets).toEqual(SAMPLE_TARGETS);
  });
});
