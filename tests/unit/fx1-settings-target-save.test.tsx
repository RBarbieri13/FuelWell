// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const params = vi.hoisted(() => ({ section: "targets" }));
const profileWrites = vi.hoisted(() => ({
  calls: [] as Array<{ columns: Record<string, unknown>; token?: string }>,
  gateLargeChanges: false,
  proposed: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => {
      const builder = { select: () => builder, eq: () => builder, single: async () => ({ data: { preferences_jsonb: {} }, error: null }) };
      return builder;
    },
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
// Stands in for the goal-context route: a large change without a token is answered with a
// signed confirmation, as the server does; everything else is written.
vi.mock("@/lib/profile-preferences", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/profile-preferences")>();
  return {
    ...actual,
    updateProfileAndVerify: async (_client: unknown, _userId: string, columns: Record<string, unknown>, _verify: unknown, token?: string) => {
      if (profileWrites.gateLargeChanges && typeof columns.calorie_target === "number" && !token) {
        profileWrites.proposed = columns;
        throw new actual.GoalChangeConfirmationRequiredError({
          token: "server-token", expiresAt: "2026-12-07T13:00:00Z", summary: "large", changes: ["Daily calories: large"],
          targets: { calories: columns.calorie_target as number, protein: columns.protein_target as number, carbs: columns.carbs_target as number, fat: columns.fat_target as number },
        });
      }
      profileWrites.calls.push({ columns, token });
    },
  };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(`section=${params.section}`),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { SettingsClient } from "@/components/settings/settings-client";
import { PreviewIdentityProvider } from "@/components/auth/preview-identity";
import { todayIsoDate, SAMPLE_TARGETS } from "@/lib/fuelwell-data";
import { getBodyLogSnapshot, resetBodyLogForIdentity } from "@/lib/use-body-log";
import { computeTargets, type TargetDrivers } from "@/lib/target-save";
import { readPreviewOnboardingOverride } from "@/lib/preview-onboarding";

const today = todayIsoDate();
const member: TargetDrivers = {
  gender: "female", weightLb: 165.3, heightIn: 65.5, dateOfBirth: "1990-03-01",
  activityLevel: "light", goal: "lose", intensity: "gentle_loss",
};
// Targets set in setup some time ago: not what today's formula gives for the same inputs.
const setupTargets = { calories: 1712, protein: 149, carbs: 166, fat: 53 };

let bodyLog: Array<{ date: string; weightKg?: number }> = [];
const bodyLogPosts: Array<{ date: string; weightKg?: number }> = [];

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
};

const signedIn = () => (
  <PreviewIdentityProvider scope="user-a">
    <SettingsClient
      email="sam@example.test"
      displayName="Sam"
      isPreview={false}
      appVersion="3.0.0"
      calorieTarget={setupTargets.calories}
      storedTargets={setupTargets}
      initialIntakePreferences={{ nutritionAggressiveness: member.intensity }}
      initialProfileInputs={{
        dateOfBirth: member.dateOfBirth, gender: member.gender, heightIn: member.heightIn, weightLb: member.weightLb,
        activityLevel: member.activityLevel, goal: member.goal, dietaryPreference: "none", allergies: "",
      }}
    />
  </PreviewIdentityProvider>
);

const sampleUser = () => (
  <PreviewIdentityProvider scope="preview">
    <SettingsClient
      email="preview@fuelwell.local"
      displayName="Alex Preview"
      isPreview
      appVersion="3.0.0"
      calorieTarget={2250}
      initialProfileInputs={{
        dateOfBirth: "1988-05-01", gender: "other", heightIn: 71, weightLb: 180.8, activityLevel: "moderate",
        goal: "lose", dietaryPreference: "none", allergies: "Shellfish", mealsPerDay: 3, experienceLevel: "intermediate",
      }}
    />
  </PreviewIdentityProvider>
);

// The Targets save's profile write; Intake answers are a second write of preferences_jsonb only.
const profileCalls = () => profileWrites.calls.filter((call) => !("preferences_jsonb" in call.columns));
const save = () => fireEvent.click(screen.getAllByRole("button", { name: /Save health profile/ })[0]);
const confirmSheet = () => screen.queryByRole("dialog", { name: "Confirm target change" });
const weightField = () => screen.getByLabelText(/Weight in (kilograms|pounds)/) as HTMLInputElement;
const typeWeight = (value: string) => {
  fireEvent.focus(weightField());
  fireEvent.change(weightField(), { target: { value } });
  fireEvent.blur(weightField());
};

beforeEach(() => {
  params.section = "targets";
  profileWrites.calls = [];
  profileWrites.gateLargeChanges = false;
  profileWrites.proposed = null;
  bodyLog = [{ date: "2026-11-01", weightKg: 74.98 }];
  bodyLogPosts.length = 0;
  resetBodyLogForIdentity(null, true);
  window.localStorage.clear();
  window.localStorage.setItem("fuelwell:units", "metric");
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false, media: query,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  }));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).startsWith("/api/body-log")) {
      const preview = window.localStorage.getItem("fx1-preview") === "1";
      if (init?.method === "POST") {
        const { entry } = JSON.parse(String(init.body));
        bodyLogPosts.push(entry);
        bodyLog = [...bodyLog.filter((e) => e.date !== entry.date), entry];
      }
      return new Response(JSON.stringify(preview ? { signedIn: false, entries: [] } : { signedIn: true, userId: "user-a", entries: bodyLog }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 503 });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("B2: Save health profile with nothing changed changes nothing", () => {
  it("a signed-in member's setup targets are kept: no target, height or weight column is sent, no confirm, no weigh-in", async () => {
    expect(computeTargets(member)).not.toEqual(setupTargets);
    render(signedIn());
    await settle();
    expect(weightField().value).toBe("75.0");
    save();
    await settle();
    expect(confirmSheet()).toBeNull();
    expect(profileCalls()).toHaveLength(1);
    const columns = profileCalls()[0].columns;
    for (const column of ["calorie_target", "protein_target", "carbs_target", "fat_target", "height_cm", "weight_kg"]) {
      expect(columns).not.toHaveProperty(column);
    }
    expect(bodyLogPosts).toEqual([]);
    expect(screen.getByText("Saved")).toBeTruthy();
  });

  it("the sample user keeps 2,250: no new targets are stored on the device", async () => {
    window.localStorage.setItem("fx1-preview", "1");
    render(sampleUser());
    await settle();
    save();
    await settle();
    expect(confirmSheet()).toBeNull();
    expect(readPreviewOnboardingOverride()?.macros).toBeUndefined();
    expect(bodyLogPosts).toEqual([]);
    expect(SAMPLE_TARGETS.calories).toBe(2250);
  });
});

describe("B3: one weight", () => {
  it("a new weight is confirmed, then saved as today's weigh-in through the body-log store and on the profile", async () => {
    render(signedIn());
    await settle();
    typeWeight("80");
    save();
    await settle();
    const sheet = confirmSheet();
    expect(sheet).not.toBeNull();
    const expected = computeTargets({ ...member, weightLb: Math.round(80 * 2.20462 * 10) / 10 });
    expect(within(sheet!).getByText(`${setupTargets.calories.toLocaleString("en-US")} kcal to ${expected.calories.toLocaleString("en-US")} kcal`)).toBeTruthy();
    expect(profileWrites.calls).toEqual([]);
    expect(bodyLogPosts).toEqual([]);

    fireEvent.click(within(sheet!).getByRole("button", { name: "Confirm change" }));
    await settle();
    expect(bodyLogPosts).toEqual([{ date: today, weightKg: 80 }]);
    expect(getBodyLogSnapshot().entries.find((entry) => entry.date === today)?.weightKg).toBe(80);
    const columns = profileCalls().at(-1)!.columns;
    expect(columns).toMatchObject({ weight_kg: 80, calorie_target: expected.calories, protein_target: expected.protein });
    expect(columns).not.toHaveProperty("height_cm");
    await settle();
    expect(weightField().value).toBe("80.0");
  });

  it("Cancel saves nothing, records no weigh-in and puts the field back", async () => {
    render(signedIn());
    await settle();
    typeWeight("80");
    save();
    await settle();
    fireEvent.click(within(confirmSheet()!).getByRole("button", { name: "Cancel" }));
    await settle();
    expect(confirmSheet()).toBeNull();
    expect(profileWrites.calls).toEqual([]);
    expect(bodyLogPosts).toEqual([]);
    expect(weightField().value).toBe("75.0");
  });

  it("a large change takes the server's signed confirmation, and the weigh-in is written only after it", async () => {
    profileWrites.gateLargeChanges = true;
    render(signedIn());
    await settle();
    typeWeight("120");
    save();
    await settle();
    expect(confirmSheet()).not.toBeNull();
    expect(bodyLogPosts).toEqual([]);
    fireEvent.click(within(confirmSheet()!).getByRole("button", { name: "Confirm change" }));
    await settle();
    expect(profileCalls().at(-1)!.token).toBe("server-token");
    expect(bodyLogPosts).toEqual([{ date: today, weightKg: 120 }]);
  });
});

describe("B11: goal and intake stay in step", () => {
  it("choosing Gain weight resets a cut to a gain intensity, and the confirm shows the targets going up", async () => {
    profileWrites.gateLargeChanges = true;
    render(signedIn());
    await settle();
    fireEvent.click(within(screen.getByRole("group", { name: "Goal" })).getByRole("button", { name: "Gain weight" }));
    save();
    await settle();
    const sheet = confirmSheet();
    expect(sheet).not.toBeNull();
    const gained = computeTargets({ ...member, goal: "gain", intensity: "lean_gain" });
    expect(gained.calories).toBeGreaterThan(setupTargets.calories);
    // A rise this large is gated by the server, so the sheet carries its signed confirmation.
    expect(profileWrites.proposed).toMatchObject({ goal: "gain", calorie_target: gained.calories, protein_target: gained.protein });
    expect(profileCalls()).toEqual([]);
    fireEvent.click(within(sheet!).getByRole("button", { name: "Confirm change" }));
    await settle();
    expect(profileCalls().at(-1)).toMatchObject({ token: "server-token", columns: { goal: "gain", calorie_target: gained.calories } });
    const intakeWrite = profileWrites.calls.find((call) => "preferences_jsonb" in call.columns)!.columns;
    expect((intakeWrite.preferences_jsonb as { onboarding: { nutritionAggressiveness: string } }).onboarding.nutritionAggressiveness).toBe("lean_gain");
  });

  it("Intake answers offer only the intensities that fit the goal, and changing one goes through the confirm", async () => {
    profileWrites.gateLargeChanges = true;
    const view = render(signedIn());
    await settle();
    params.section = "coach-preferences";
    view.rerender(signedIn());
    await settle();
    expect(screen.queryByRole("button", { name: "Lean gain" })).toBeNull();
    expect(screen.getByRole("button", { name: "Gentle cut" }).getAttribute("aria-pressed")).toBe("true");

    params.section = "targets";
    view.rerender(signedIn());
    await settle();
    fireEvent.click(within(screen.getByRole("group", { name: "Goal" })).getByRole("button", { name: "Gain weight" }));
    params.section = "coach-preferences";
    view.rerender(signedIn());
    await settle();
    expect(screen.queryByRole("button", { name: "Gentle cut" })).toBeNull();
    expect(screen.getByRole("button", { name: "Lean gain" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Muscle gain" }));
    fireEvent.click(screen.getAllByRole("button", { name: /Save changes/ })[0]);
    await settle();
    expect(confirmSheet()).not.toBeNull();
    expect(profileCalls()).toEqual([]);
    expect(profileWrites.calls).toEqual([]);
  });
});
