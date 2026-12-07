import { type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ result: { data: null as unknown, error: null as { code?: string } | null } }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined }),
}));
vi.mock("@/lib/app-identity", () => ({
  resolveAppIdentity: async () => {
    const builder = { select: () => builder, eq: () => builder, single: async () => state.result };
    return { mode: "authenticated", user: { id: "user-1", email: "member@example.test" }, supabase: { from: () => builder } };
  },
}));

const { default: SettingsPage } = await import("@/app/app/settings/page");
const { SettingsClient } = await import("@/components/settings/settings-client");

const inputs = (element: ReactElement) =>
  (element.props as { initialProfileInputs?: Record<string, unknown> }).initialProfileInputs;

describe("SET-LOAD settings page on a failed profile read", () => {
  beforeEach(() => {
    state.result = { data: { display_name: "Sam", goal: "gain", activity_level: "active", weight_kg: 90, height_cm: 180 }, error: null };
  });

  it("passes the stored answers to the form when the read succeeds", async () => {
    const element = await SettingsPage();
    expect(element.type).toBe(SettingsClient);
    expect(inputs(element)).toMatchObject({ goal: "gain", activityLevel: "active", weightLb: 198.4, heightIn: 70.9 });
  });

  it("shows unavailable and no form when the read fails, so defaults cannot be saved over the stored answers", async () => {
    state.result = { data: null, error: { code: "57P01" } };
    const element = await SettingsPage();
    expect(element.type).not.toBe(SettingsClient);
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Settings are unavailable");
    expect(html).toContain('role="alert"');
    expect(html).toContain("Try again");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
  });

  it("treats a missing row as a new account, not as a failure", async () => {
    state.result = { data: null, error: { code: "PGRST116" } };
    const element = await SettingsPage();
    expect(element.type).toBe(SettingsClient);
  });
});
