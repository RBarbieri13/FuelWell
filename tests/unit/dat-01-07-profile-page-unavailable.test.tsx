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

const { default: ProfilePage } = await import("@/app/app/profile/page");
const { ProfileClient } = await import("@/app/app/profile/profile-client");

const targets = (element: ReactElement) => (element.props as { calorieTarget?: number }).calorieTarget;

describe("DAT-01.07 profile page on a failed read", () => {
  beforeEach(() => {
    state.result = { data: { display_name: "Sam", calorie_target: 1800, protein_target: 140, carbs_target: 180, fat_target: 60 }, error: null };
  });

  it("passes the stored targets when the read succeeds", async () => {
    const element = await ProfilePage();
    expect(element.type).toBe(ProfileClient);
    expect(targets(element)).toBe(1800);
  });

  it("shows unavailable and no default target when the read fails", async () => {
    state.result = { data: null, error: { code: "57P01" } };
    const element = await ProfilePage();
    expect(element.type).not.toBe(ProfileClient);
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Profile is unavailable");
    expect(html).toContain("Try again");
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/\d/);
  });

  it("treats a missing row as a new account, not as a failure", async () => {
    state.result = { data: null, error: { code: "PGRST116" } };
    const element = await ProfilePage();
    expect(element.type).toBe(ProfileClient);
  });
});
