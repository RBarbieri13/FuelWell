// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Only a signed-in member with setup unfinished sees "Needs setup"; preview always passes onboardingComplete.
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
    },
    from: () => { throw new Error("no profile write is expected"); },
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { ProfileClient } from "@/app/app/profile/profile-client";

afterEach(cleanup);

const renderProfile = (onboardingComplete: boolean) =>
  render(
    <ProfileClient
      email="owner@example.test" displayName="Sam"
      calorieTarget={2200} proteinTarget={160} carbsTarget={220} fatTarget={70}
      goal="maintain" activityLevel="moderate" weightKg={80} heightCm={180}
      onboardingComplete={onboardingComplete}
    />,
  );

describe("Profile setup tag", () => {
  it("Needs setup uses the lemon attention role, not coral", () => {
    renderProfile(false);
    const tag = screen.getByText("Needs setup");
    expect(tag.className).toContain("bg-lemon-50");
    expect(tag.className).toContain("text-lemon-700");
    expect(tag.className).not.toMatch(/accent-/);
  });

  it("Setup complete stays a plain tag", () => {
    renderProfile(true);
    const tag = screen.getByText("Setup complete");
    expect(tag.className).not.toMatch(/lemon-|accent-/);
  });
});
