import { afterEach, describe, expect, it, vi } from "vitest";
import { coachChatStorageKey } from "@/lib/coach/chat-storage";
import { goalPlanStorageKey, integrationSummaryStorageKey } from "@/lib/use-goal-context";
import {
  clearUserScopedIdentityCaches,
  combineHeightParts,
  normalizeAllergies,
  normalizeDisplayName,
  onboardingDraftStorageKey,
  preferenceStorageKey,
  normalizeGoalTimeline,
  splitHeightInches,
  toggleAllergySelection,
  updateProfileAndVerify,
  type ProfileUpdateClient,
} from "@/lib/profile-preferences";
import { coachSentKey } from "@/lib/coach-activity";
import { firstDayKey } from "@/lib/first-day";
import { recentAddsKey } from "@/lib/grocery-logic";
import { mealTrayKey } from "@/lib/log/meal-tray";
import { readDeviceState, writeDeviceState } from "@/lib/use-device-state";
import { readRecoveryEntry, recoveryStorageKey, saveRecoveryEntry } from "@/lib/use-recovery-log";
import { waistKey } from "@/lib/waist-log";
import { sessionStorageKey } from "@/lib/workout-session";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  get length() { return this.values.size; }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function makeProfileClient(result: {
  data: Record<string, unknown> | null;
  error: { message: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const select = vi.fn(() => ({ maybeSingle }));
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  return { client: { from } as ProfileUpdateClient, update, eq, select };
}

describe("profile preference mappings", () => {
  it("retains Robby as the persisted display name", () => {
    expect(normalizeDisplayName("  Robby  ")).toBe("Robby");
  });

  it("round-trips normalized height through separate feet and inches", () => {
    expect(combineHeightParts(5, 11)).toBe(71);
    expect(splitHeightInches(71)).toEqual({ feet: 5, inches: 11 });
    expect(combineHeightParts(6, 12)).toBe(83);
  });

  it("treats None as an exclusive clear action and never stores it", () => {
    expect(toggleAllergySelection(["Dairy", "None"], "None")).toEqual([]);
    expect(toggleAllergySelection([], "Shellfish")).toEqual(["Shellfish"]);
    expect(normalizeAllergies(["None", " dairy ", "Dairy", ""])).toEqual(["dairy"]);
  });

  it("maps the legacy urgent value to the Aggressive timeline", () => {
    expect(normalizeGoalTimeline("urgent")).toBe("aggressive");
    expect(normalizeGoalTimeline("aggressive")).toBe("aggressive");
  });
});

describe("verified profile saves", () => {
  it("returns only after the affected row matches", async () => {
    const { client } = makeProfileClient({
      data: { id: "user-1", display_name: "Robby" },
      error: null,
    });
    await expect(
      updateProfileAndVerify(client, "user-1", { display_name: "Robby" })
    ).resolves.toMatchObject({ display_name: "Robby" });
  });

  it("keeps a save failure actionable when the row is missing", async () => {
    const { client } = makeProfileClient({ data: null, error: null });
    await expect(
      updateProfileAndVerify(client, "user-1", { display_name: "Robby" })
    ).rejects.toThrow("could not be verified");
  });

  it("surfaces database save failures", async () => {
    const { client } = makeProfileClient({ data: null, error: { message: "Write denied" } });
    await expect(
      updateProfileAndVerify(client, "user-1", { display_name: "Robby" })
    ).rejects.toThrow("Write denied");
  });

  it("clears coach and goal caches alongside the identity-scoped profile caches", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    storage.setItem(onboardingDraftStorageKey("user-1"), "draft");
    storage.setItem(preferenceStorageKey("user-1"), "prefs");
    storage.setItem(coachChatStorageKey("user-1"), "chat");
    storage.setItem(goalPlanStorageKey("user-1"), "goal");
    storage.setItem(integrationSummaryStorageKey("user-1"), "integration");
    storage.setItem("fuelwell-meal-plan-user-v2:user-1:2026-08-10", "meal plan");
    storage.setItem("fuelwell-day-log-user-v1:user-1:2026-08-09", "meals");
    storage.setItem("fuelwell-workout-log-user-v2:user-1:2026-08-09", "workouts");
    storage.setItem("fuelwell-body-log-user-v2:user-1:2026-08-09", "body");
    storage.setItem("fuelwell-grocery-user-v2:user-1:2026-08-09", "groceries");
    storage.setItem("fuelwell-day-log-preview-v1:2026-08-09", "preview");

    clearUserScopedIdentityCaches("user-1");

    expect(storage.getItem(onboardingDraftStorageKey("user-1"))).toBeNull();
    expect(storage.getItem(preferenceStorageKey("user-1"))).toBeNull();
    expect(storage.getItem(coachChatStorageKey("user-1"))).toBeNull();
    expect(storage.getItem(goalPlanStorageKey("user-1"))).toBeNull();
    expect(storage.getItem(integrationSummaryStorageKey("user-1"))).toBeNull();
    expect(storage.getItem("fuelwell-meal-plan-user-v2:user-1:2026-08-10")).toBeNull();
    expect(storage.getItem("fuelwell-day-log-user-v1:user-1:2026-08-09")).toBeNull();
    expect(storage.getItem("fuelwell-workout-log-user-v2:user-1:2026-08-09")).toBeNull();
    expect(storage.getItem("fuelwell-body-log-user-v2:user-1:2026-08-09")).toBeNull();
    expect(storage.getItem("fuelwell-grocery-user-v2:user-1:2026-08-09")).toBeNull();
    expect(storage.getItem("fuelwell-day-log-preview-v1:2026-08-09")).toBe("preview");
  });

  describe("device keys at sign-out and account deletion, two accounts on one device", () => {
    const day = "2026-12-05";
    const accounts = ["user-1", "user-10", "preview"] as const;
    const shortLived = (id: string) => [
      sessionStorageKey(id, "workout-a"),
      `fuelwell-workout-swaps-v1:${id}:workout-a`,
      `fuelwell-workout-kit-v1:${id}:workout-a`,
      coachSentKey(id),
      mealTrayKey(id, day, "breakfast"),
      recentAddsKey(id),
    ];
    const deviceOnly = (id: string) => [waistKey(id), recoveryStorageKey(id, day), firstDayKey(id)];

    function seed() {
      const storage = new MemoryStorage();
      vi.stubGlobal("window", { localStorage: storage });
      for (const id of accounts) {
        for (const key of [...shortLived(id), ...deviceOnly(id)]) storage.setItem(key, `"${id}"`);
      }
      return storage;
    }

    function expectUntouched(storage: MemoryStorage, id: string) {
      for (const key of [...shortLived(id), ...deviceOnly(id)]) expect(storage.getItem(key)).toBe(`"${id}"`);
    }

    it("sign-out clears the short-lived keys and keeps the waist log and check-ins", () => {
      const storage = seed();

      clearUserScopedIdentityCaches("user-1");

      for (const key of shortLived("user-1")) expect(storage.getItem(key)).toBeNull();
      for (const key of deviceOnly("user-1")) expect(storage.getItem(key)).toBe('"user-1"');
      expectUntouched(storage, "user-10");
      expectUntouched(storage, "preview");
    });

    it("sign-out by name behaves as the default", () => {
      const storage = seed();

      clearUserScopedIdentityCaches("user-1", "sign-out");

      for (const key of shortLived("user-1")) expect(storage.getItem(key)).toBeNull();
      for (const key of deviceOnly("user-1")) expect(storage.getItem(key)).toBe('"user-1"');
    });

    it("account deletion removes every device key of that account and no other", () => {
      const storage = seed();

      clearUserScopedIdentityCaches("user-1", "account-deleted");

      for (const key of [...shortLived("user-1"), ...deviceOnly("user-1")]) expect(storage.getItem(key)).toBeNull();
      expectUntouched(storage, "user-10");
      expectUntouched(storage, "preview");
    });

    it("forgets values held in memory so a later sign-in on the tab reads storage afresh", () => {
      vi.stubGlobal("window", { localStorage: new MemoryStorage() });
      const swaps = "fuelwell-workout-swaps-v1:user-1:workout-b";
      const otherSwaps = "fuelwell-workout-swaps-v1:user-10:workout-b";
      writeDeviceState(swaps, { squat: "goblet" });
      writeDeviceState(otherSwaps, { squat: "split" });
      saveRecoveryEntry("user-1", { sleepMinutes: 420 }, day);

      clearUserScopedIdentityCaches("user-1");

      expect(readDeviceState(swaps, {})).toEqual({});
      expect(readDeviceState(otherSwaps, {})).toEqual({ squat: "split" });
      expect(readRecoveryEntry("user-1", day)).toEqual({ sleepMinutes: 420 });

      clearUserScopedIdentityCaches("user-1", "account-deleted");

      expect(readRecoveryEntry("user-1", day)).toBeNull();
    });
  });
});
