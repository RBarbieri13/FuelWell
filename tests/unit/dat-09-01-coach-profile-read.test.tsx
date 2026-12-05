// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Lookup = { data: { user: { id: string } | null }; error: unknown };
type Row = { data: Record<string, unknown> | null; error: unknown };

const authError = (name: string, status?: number) => Object.assign(new Error(name), { name, status });

const browser = vi.hoisted(() => ({
  lookup: (): Lookup => ({ data: { user: null }, error: null }),
  row: (): Row => ({ data: null, error: null }),
  profileReads: [] as string[],
  profiles: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getUser: async () => browser.lookup() },
    from: (table: string) => ({
      select: () => ({
        eq: (_column: string, id: string) => ({
          single: async () => {
            browser.profileReads.push(`${table}:${id}`);
            return browser.row();
          },
        }),
      }),
    }),
  }),
}));
// The page hands the profile it loaded to the chat hook: record it there.
vi.mock("@/lib/coach/client-store", () => ({
  useCoachChat: (profile: Record<string, unknown>) => {
    browser.profiles.push(profile);
    return {
      items: [], busy: false, hasEarlier: false, loadingEarlier: false,
      sendMessage: async () => {}, handleCardAction: async () => {}, newConversation: () => {},
      retryLastTurn: async () => {}, loadEarlier: async () => {},
    };
  },
}));
vi.mock("@/lib/use-day-log", () => ({
  useDayLog: () => ({
    totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    targets: { calories: 2000, protein: 150, carbs: 200, fat: 70 },
  }),
  // The welcome reads kcal left from the one day-budget source (fault 12).
  useDayBudget: () => ({
    context: {
      targets: { calories: 2000, protein: 150, carbs: 200, fat: 70 },
      totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      remaining: { calories: 2000, protein: 150, carbs: 200, fat: 70 },
      mealCount: 0,
      dataSources: [],
      guidance: { headline: "", nextMeal: "", sourceNote: "" },
    },
    loaded: true,
    notice: null,
    meals: [],
    totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
  }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import CoachPage from "@/app/app/coach/page";
import { PreviewIdentityProvider } from "@/components/auth/preview-identity";

const SAVED_ROW = {
  display_name: "Sam", goal: "gain", activity_level: "active",
  dietary_preference: "vegetarian", weight_kg: 80, height_cm: 180,
};
const UNLOADED = { displayName: undefined, goal: "lose", dietaryPreference: "none" };

async function openCoach() {
  render(
    <PreviewIdentityProvider scope="user-a">
      <CoachPage />
    </PreviewIdentityProvider>,
  );
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  browser.lookup = () => ({ data: { user: { id: "user-a" } }, error: null });
  browser.row = () => ({ data: SAVED_ROW, error: null });
  browser.profileReads = [];
  browser.profiles = [];
});

afterEach(() => {
  cleanup();
});

describe("DAT-09.01 Coach profile read", () => {
  it("reads the profile of the account the browser session confirms", async () => {
    await openCoach();
    expect(browser.profileReads).toEqual(["profiles:user-a"]);
    expect(browser.profiles.at(-1)).toEqual({
      displayName: "Sam", goal: "gain", activityLevel: "active",
      dietaryPreference: "vegetarian", weightKg: 80, heightCm: 180,
    });
  });

  it.each([
    ["the lookup fails", authError("AuthRetryableFetchError", 0)],
    ["the auth server errors", authError("AuthApiError", 500)],
    ["there is no session", authError("AuthSessionMissingError", 400)],
  ])("sends no profile read when %s, even though the server resolved an account for the page", async (_label, error) => {
    browser.lookup = () => ({ data: { user: null }, error });
    await openCoach();
    expect(browser.profileReads).toEqual([]);
    expect(browser.profiles.at(-1)).toEqual(UNLOADED);
  });

  it.each([
    ["fails", { data: null, error: { message: "permission denied" } }],
    ["finds no row", { data: null, error: null }],
  ])("does not build a profile from a read that %s", async (_label, row) => {
    browser.row = () => row;
    await openCoach();
    expect(browser.profileReads).toEqual(["profiles:user-a"]);
    // The page renders again for the clock, prompt and day stores; every render must keep the unloaded profile.
    expect(browser.profiles.length).toBeGreaterThan(0);
    for (const profile of browser.profiles) expect(profile).toEqual(UNLOADED);
  });
});
