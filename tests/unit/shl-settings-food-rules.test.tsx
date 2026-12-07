// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const params = vi.hoisted(() => ({ section: "units" as string | null }));
const profileWrites = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>>, fail: false }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "user-a" } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
    },
  }),
}));
vi.mock("@/lib/client-identity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/client-identity")>()),
  confirmSessionOwner: async () => ({ ok: true, userId: "user-a" }),
}));
vi.mock("@/lib/profile-preferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/profile-preferences")>()),
  updateProfileAndVerify: async (_client: unknown, _userId: string, columns: Record<string, unknown>) => {
    if (profileWrites.fail) throw new Error("Profile save failed.");
    profileWrites.calls.push(columns);
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(params.section ? `section=${params.section}` : ""),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { SettingsClient } from "@/components/settings/settings-client";
import { foodRulesUpdate } from "@/components/settings/food-rules";
import {
  configurePreferencesPersistence,
  getPreferences,
  hydratePreferencesFromServer,
} from "@/lib/use-preferences";

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const client = () => (
  <SettingsClient
    email="sam@example.test"
    displayName="Sam"
    isPreview={false}
    appVersion="3.0.0"
    initialProfileInputs={{ allergies: "Dairy", dietaryPreference: "none" }}
  />
);

beforeEach(() => {
  params.section = "units";
  profileWrites.calls = [];
  profileWrites.fail = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false, media: query,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  }));
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  configurePreferencesPersistence("user-a", async (next) => next);
  hydratePreferencesFromServer({ ...getPreferences(), allergies: [] }, "user-a");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SHL-07 food rules: one write for Units and food and Targets", () => {
  it("builds the same allergy list for the profile and for suggestions", () => {
    const update = foodRulesUpdate({ allergies: " Dairy, shellfish,dairy, None ", dietaryPreference: "vegan" });
    expect(update.columns).toEqual({ allergies: ["Dairy", "shellfish"], dietary_preference: "vegan" });
    expect(update.preferences).toEqual({ allergies: ["Dairy", "shellfish"] });
    expect(update.inputs).toEqual({ allergies: "Dairy, shellfish", dietaryPreference: "vegan" });
    expect(foodRulesUpdate({ dietaryPreference: "keto" }).preferences).toEqual({});
  });

  it("an allergy tapped in Units saves to the profile and suggestions, says so, and shows in Targets", async () => {
    const view = render(client());
    await settle();
    const allergies = screen.getByRole("group", { name: "Allergies" });
    fireEvent.click(within(allergies).getByRole("button", { name: "Shellfish" }));
    await settle();

    expect(profileWrites.calls).toContainEqual({ allergies: ["Dairy", "Shellfish"] });
    expect(getPreferences().allergies).toEqual(expect.arrayContaining(["Dairy", "Shellfish"]));
    expect(screen.getByRole("status").textContent).toMatch(/Shellfish added/);
    expect(within(allergies).getByRole("button", { name: "Shellfish" }).getAttribute("aria-pressed")).toBe("true");

    // Cohesion audit #19: Targets shows the list and links to the one place it is edited.
    params.section = "targets";
    view.rerender(client());
    await settle();
    expect(screen.getByText("Dairy, Shellfish")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Edit allergies in Units and food/ }).getAttribute("href")).toBe("/app/settings?section=units");
  });

  it("Sesame is a chip in both places and flows to the profile and suggestions", async () => {
    const view = render(client());
    await settle();
    const allergies = screen.getByRole("group", { name: "Allergies" });
    fireEvent.click(within(allergies).getByRole("button", { name: "Sesame" }));
    await settle();

    expect(profileWrites.calls).toContainEqual({ allergies: ["Dairy", "Sesame"] });
    expect(getPreferences().allergies).toEqual(expect.arrayContaining(["Dairy", "Sesame"]));

    params.section = "targets";
    view.rerender(client());
    await settle();
    expect(screen.getByText("Dairy, Sesame")).toBeTruthy();
  });

  it("a chip tap in Units is undone from the toast, and the undo saves too", async () => {
    render(client());
    await settle();
    const allergies = screen.getByRole("group", { name: "Allergies" });
    fireEvent.click(within(allergies).getByRole("button", { name: "Dairy" }));
    await settle();
    expect(profileWrites.calls).toContainEqual({ allergies: [] });

    fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: /undo/i }));
    await settle();
    expect(profileWrites.calls.at(-1)).toEqual({ allergies: ["Dairy"] });
    expect(within(allergies).getByRole("button", { name: "Dairy" }).getAttribute("aria-pressed")).toBe("true");
  });

  // Cohesion audit #19: the free-text allergy field moved from Targets to Units and food,
  // the one place allergies are edited; a typed allergy is still undone from the toast.
  it("a typed allergy in Units is saved and undone from the toast", async () => {
    render(client());
    await settle();
    const field = screen.getByLabelText("Other allergies or foods to avoid") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Kiwi" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await settle();
    expect(profileWrites.calls).toContainEqual({ allergies: ["Dairy", "Kiwi"] });
    expect(within(screen.getByRole("group", { name: "Allergies" })).getByRole("button", { name: "Kiwi" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: /undo/i }));
    await settle();
    expect(profileWrites.calls.at(-1)).toEqual({ allergies: ["Dairy"] });
  });

  it("food style saves the same column Targets edits", async () => {
    const view = render(client());
    await settle();
    fireEvent.click(within(screen.getByRole("group", { name: "Food style" })).getByRole("button", { name: "Vegan" }));
    await settle();
    expect(profileWrites.calls).toContainEqual({ dietary_preference: "vegan" });

    params.section = "targets";
    view.rerender(client());
    await settle();
    // Diet is a choice-chip group since W2M #18 (was a native select); the chosen chip is pressed.
    expect(within(screen.getByRole("group", { name: "Diet" })).getByRole("button", { name: "Vegan" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("a failed save puts the chip back and says it did not save", async () => {
    profileWrites.fail = true;
    render(client());
    await settle();
    const allergies = screen.getByRole("group", { name: "Allergies" });
    fireEvent.click(within(allergies).getByRole("button", { name: "Shellfish" }));
    await settle();
    expect(within(allergies).getByRole("button", { name: "Shellfish" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("alert").textContent).toMatch(/Profile save failed/);
    expect(getPreferences().allergies).not.toContain("Shellfish");
  });
});
