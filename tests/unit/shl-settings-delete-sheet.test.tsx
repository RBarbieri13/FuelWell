// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const params = vi.hoisted(() => ({ section: "account" as string | null }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "user-a" } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(params.section ? `section=${params.section}` : ""),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { SettingsClient } from "@/components/settings/settings-client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  params.section = "account";
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "https://fuelwell.test").pathname;
    if (path === "/api/account/delete" && init?.method === "POST") {
      return json({ confirmationPhrase: "DELETE sam@example.test", expiresAt: new Date(Date.now() + 600_000).toISOString() });
    }
    return json({ error: "not available in this test" }, 503);
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SHL-14 delete account sheet", () => {
  it("lists what is lost, shows the phrase and its 10 minutes, and unlocks only on the exact phrase", async () => {
    render(<SettingsClient email="sam@example.test" displayName="Sam" isPreview={false} appVersion="3.0.0" />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    await settle();

    const sheet = screen.getByRole("dialog", { name: "Delete your account?" });
    expect(within(sheet).getByText("Every meal, workout and weigh-in")).toBeTruthy();
    expect(within(sheet).getByText("DELETE sam@example.test")).toBeTruthy();
    expect(within(sheet).getByText("This phrase works for 10 minutes.")).toBeTruthy();

    const confirm = within(sheet).getByRole("button", { name: /Permanently delete/ }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(sheet).getByLabelText("Delete confirmation phrase"), { target: { value: "DELETE sam@example" } });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(sheet).getByLabelText("Delete confirmation phrase"), { target: { value: "delete sam@example.test" } });
    expect(confirm.disabled).toBe(false);
    expect(within(sheet).getByRole("button", { name: "Keep my account" })).toBeTruthy();
  });

  it("opens the section named in ?section= and keeps Sign out in the list", async () => {
    params.section = "help";
    render(<SettingsClient email="sam@example.test" displayName="Sam" isPreview={false} appVersion="3.0.0" />);
    await settle();
    expect(screen.getByRole("heading", { level: 2, name: "Help and about" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  });
});
