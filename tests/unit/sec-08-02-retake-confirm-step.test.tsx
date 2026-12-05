// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AuthCallback = (event: string, session: { user: { id: string } } | null) => void;
type Targets = { calories: number; protein: number; carbs: number; fat: number };

// The completed account that retakes the quiz. `row` is its profiles row; the
// browser's own update is recorded, and answers with the row as the database would.
const account = vi.hoisted(() => ({
  row: {} as Record<string, unknown>,
  profileUpdates: [] as Record<string, unknown>[],
  failProfileUpdate: false,
}));
const router = vi.hoisted(() => ({ pushed: [] as string[] }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "user-a" } }, error: null }),
      onAuthStateChange: (callback: AuthCallback) => {
        void Promise.resolve().then(() => callback("INITIAL_SESSION", { user: { id: "user-a" } }));
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
    from: () => {
      let values: Record<string, unknown> = {};
      const builder = {
        update: (next: Record<string, unknown>) => { values = next; return builder; },
        eq: () => builder,
        select: () => builder,
        maybeSingle: async () => {
          account.profileUpdates.push(values);
          if (account.failProfileUpdate) return { data: null, error: { message: "The profile write failed." } };
          Object.assign(account.row, values);
          return { data: { id: "user-a", ...account.row }, error: null };
        },
      };
      return builder;
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: (href: string) => { router.pushed.push(href); }, refresh: () => {}, replace: () => {} }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import OnboardingPage from "@/app/app/onboarding/page";
import { IdentityStoreBoundary } from "@/components/auth/identity-store-boundary";
import { synchronizeIdentityScope } from "@/lib/profile-preferences";

const PLAN_STEP = 16;
const QUIZ = {
  displayName: "Sam", dateOfBirth: "1990-04-02", gender: "male", heightIn: 70, weightLb: 180,
  activityLevel: "moderate", goal: "lose", preferredWorkoutTypes: ["strength"],
};
const CHANGES = ["Daily calories: 3200 kcal to 2100 kcal", "Protein: 220 g to 160 g"];
const SERVER_SAVED = ["calorie_target", "protein_target", "carbs_target", "fat_target", "onboarding_complete"];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type TargetWrite = { profileTargets: Targets; completeOnboarding?: boolean; confirmationToken?: string; expectedUserId: string };

// The goal route as the page meets it: an unconfirmed high-impact change gets
// 409 with a confirmation, and the last token it issued lets the same change through.
function server(options: { tokens?: string[] } = {}) {
  const tokens = options.tokens ?? ["token-1"];
  const targetWrites: TargetWrite[] = [];
  const draftDeletes: unknown[] = [];
  let issued = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "https://fuelwell.test").pathname;
    const method = init?.method ?? "GET";
    if (path === "/api/user-state/onboarding-draft") {
      if (method === "DELETE") draftDeletes.push(JSON.parse(String(init?.body)));
      return json({ userId: "user-a", draft: method === "GET" ? { step: PLAN_STEP, data: QUIZ } : null });
    }
    if (path !== "/api/user-state/goal-context" || method !== "PUT") return json({ error: "not available in this test" }, 503);
    const body = JSON.parse(String(init?.body)) as TargetWrite;
    targetWrites.push(body);
    if (issued < tokens.length || body.confirmationToken !== tokens[tokens.length - 1]) {
      const token = tokens[Math.min(issued, tokens.length - 1)];
      issued += 1;
      return json({
        confirmationRequired: true, confirmationToken: token, expiresAt: "2026-12-03T12:10:00.000Z",
        summary: "This is a large change to your daily targets.", changes: CHANGES,
      }, 409);
    }
    Object.assign(account.row, {
      calorie_target: body.profileTargets.calories, protein_target: body.profileTargets.protein,
      carbs_target: body.profileTargets.carbs, fat_target: body.profileTargets.fat, onboarding_complete: true,
    });
    return json({ userId: "user-a", profileTargets: body.profileTargets });
  }));
  return { targetWrites, draftDeletes };
}

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

async function finishTheQuiz() {
  render(
    <IdentityStoreBoundary initialUserId="user-a" preview={false} observeAuth>
      <OnboardingPage />
    </IdentityStoreBoundary>,
  );
  await settle();
  fireEvent.click(screen.getByRole("button", { name: "Complete setup" }));
  await settle();
}

const confirmStep = () => screen.queryByRole("dialog", { name: "Confirm target change" });

beforeEach(() => {
  // The setup header now holds the account menu, whose sheet reads matchMedia (SHL fix 5D).
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
  account.row = { calorie_target: 3200, protein_target: 220, carbs_target: 380, fat_target: 100, onboarding_complete: true };
  account.profileUpdates = [];
  account.failProfileUpdate = false;
  router.pushed = [];
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
});

afterEach(() => {
  cleanup();
  synchronizeIdentityScope({ mode: "anonymous" });
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("SEC-08.02 retaking the setup quiz when the new targets need confirmation", () => {
  it("shows the changes with Confirm and Cancel, and saves nothing before the choice", async () => {
    const api = server();
    await finishTheQuiz();

    const dialog = confirmStep();
    expect(dialog).not.toBeNull();
    for (const change of CHANGES) {
      const [label, value] = change.split(": ");
      expect(dialog!.textContent).toContain(label);
      expect(dialog!.textContent).toContain(value);
    }
    expect(within(dialog!).getByRole("button", { name: "Confirm change" })).toBeTruthy();
    expect(within(dialog!).getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Open Settings/);

    expect(api.targetWrites).toHaveLength(1);
    expect(api.targetWrites[0].confirmationToken).toBeUndefined();
    expect(account.profileUpdates).toEqual([]);
    expect(account.row.calorie_target).toBe(3200);
    expect(api.draftDeletes).toEqual([]);
    expect(router.pushed).toEqual([]);
  });

  it("finishes on Confirm with the token and the same targets, then saves the answers", async () => {
    const api = server();
    await finishTheQuiz();

    fireEvent.click(within(confirmStep()!).getByRole("button", { name: "Confirm change" }));
    await settle();

    expect(api.targetWrites).toHaveLength(2);
    expect(api.targetWrites[1]).toMatchObject({
      confirmationToken: "token-1", completeOnboarding: true, expectedUserId: "user-a",
      profileTargets: api.targetWrites[0].profileTargets,
    });
    expect(account.profileUpdates).toHaveLength(1);
    expect(account.profileUpdates[0]).toMatchObject({ display_name: "Sam", goal: "lose", activity_level: "moderate" });
    for (const column of SERVER_SAVED) expect(account.profileUpdates[0]).not.toHaveProperty(column);
    expect(account.row.calorie_target).toBe(api.targetWrites[0].profileTargets.calories);
    expect(api.draftDeletes).toHaveLength(1);
    expect(router.pushed).toEqual(["/app/dashboard?setup=complete"]);
    expect(confirmStep()).toBeNull();
  });

  it("saves nothing on Cancel and keeps the quiz answers on the page", async () => {
    const api = server();
    await finishTheQuiz();

    fireEvent.click(within(confirmStep()!).getByRole("button", { name: "Cancel" }));
    await settle();

    expect(confirmStep()).toBeNull();
    expect(api.targetWrites).toHaveLength(1);
    expect(account.profileUpdates).toEqual([]);
    expect(account.row.calorie_target).toBe(3200);
    expect(api.draftDeletes).toEqual([]);
    expect(router.pushed).toEqual([]);
    expect(screen.getByRole("button", { name: "Complete setup" })).toBeTruthy();
  });

  it("shows the new confirmation when the first one is no longer valid", async () => {
    const api = server({ tokens: ["token-1", "token-2"] });
    await finishTheQuiz();

    fireEvent.click(within(confirmStep()!).getByRole("button", { name: "Confirm change" }));
    await settle();

    expect(confirmStep()!.textContent).toMatch(/no longer valid/);
    expect(account.profileUpdates).toEqual([]);
    expect(router.pushed).toEqual([]);

    fireEvent.click(within(confirmStep()!).getByRole("button", { name: "Confirm change" }));
    await settle();

    expect(api.targetWrites.map((write) => write.confirmationToken)).toEqual([undefined, "token-1", "token-2"]);
    expect(account.profileUpdates).toHaveLength(1);
    expect(router.pushed).toEqual(["/app/dashboard?setup=complete"]);
  });

  it("closes the confirm step and shows the error when the answers fail to save after a confirmed change", async () => {
    server();
    account.failProfileUpdate = true;
    await finishTheQuiz();

    fireEvent.click(within(confirmStep()!).getByRole("button", { name: "Confirm change" }));
    await settle();

    expect(confirmStep()).toBeNull();
    expect(document.body.textContent).toContain("The profile write failed.");
    expect(router.pushed).toEqual([]);
  });
});
