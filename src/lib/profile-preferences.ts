import { clearCoachChatForUser } from "@/lib/coach/chat-storage";
import { clearMealPlanCacheForUser, resetMealPlanForIdentity } from "@/lib/use-meal-plan";
import { clearGoalContextForUser } from "@/lib/use-goal-context";
import {
  resetDayLogForIdentity,
  type IdentityScope,
} from "@/lib/use-day-log";
import { resetWorkoutLogForIdentity } from "@/lib/use-workout-log";
import { resetBodyLogForIdentity } from "@/lib/use-body-log";
import { resetGroceryListForIdentity } from "@/lib/use-grocery-list";
import { assertAuthenticatedResponseOwner } from "@/lib/authenticated-storage-types";
import type { MacroTargets } from "@/lib/fuelwell-data";
import { coachSentKey } from "@/lib/coach-activity";
import { firstDayKey } from "@/lib/first-day";
import { recentAddsKey } from "@/lib/grocery-logic";
import { MEAL_TRAY_STORAGE_PREFIX } from "@/lib/log/meal-tray";
import { forgetDeviceState } from "@/lib/use-device-state";
import { forgetRecoveryEntries, recoveryStorageKey } from "@/lib/use-recovery-log";
import { waistKey } from "@/lib/waist-log";
import { sessionStorageKey } from "@/lib/workout-session";

export const PREVIEW_IDENTITY_SCOPE = "preview";

const ONBOARDING_DRAFT_PREFIX = "fuelwell:onboarding:v2";
const PREFERENCES_PREFIX = "fuelwell:preferences:v2";
const USER_HEALTH_CACHE_PREFIXES = [
  "fuelwell-day-log-user-v1",
  "fuelwell-workout-log-user-v2",
  "fuelwell-body-log-user-v2",
  "fuelwell-grocery-user-v2",
] as const;
// Kept in step with swapsKey and kitKey in components/workouts/workout-detail.tsx.
const WORKOUT_DEVICE_PREFIXES = ["fuelwell-workout-swaps-v1", "fuelwell-workout-kit-v1"] as const;

/**
 * Sign-out keeps the waist log and the sleep and soreness check-ins: they live only on this
 * device, so removing them would delete the member's only copy. Account deletion removes them.
 */
export type IdentityClearReason = "sign-out" | "account-deleted";

export type HeightParts = {
  feet: number | "";
  inches: number | "";
};

export type ProfileUpdateClient = {
  from(table: "profiles"): {
    update(values: Record<string, unknown>): {
      eq(column: "id", value: string): {
        select(columns: string): {
          maybeSingle(): Promise<{
            data: Record<string, unknown> | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };
};

export function splitHeightInches(totalInches: number | "" | null | undefined): HeightParts {
  if (totalInches === "" || totalInches == null || !Number.isFinite(totalInches)) {
    return { feet: "", inches: "" };
  }

  const normalized = Math.max(0, Math.round(totalInches));
  return {
    feet: Math.floor(normalized / 12),
    inches: normalized % 12,
  };
}

export function combineHeightParts(feet: number | "", inches: number | ""): number | "" {
  if (feet === "") return "";
  const normalizedFeet = Math.max(0, Math.floor(feet));
  const normalizedInches = inches === "" ? 0 : Math.min(11, Math.max(0, Math.floor(inches)));
  return normalizedFeet * 12 + normalizedInches;
}

export function normalizeGoalTimeline(value: unknown): string {
  if (value === "urgent" || value === "aggressive") return "aggressive";
  if (value === "patient" || value === "steady") return value;
  return "steady";
}

export function normalizeAllergies(values: unknown): string[] {
  if (!Array.isArray(values)) return [];

  const seen = new Set<string>();
  return values.flatMap((value) => {
    if (typeof value !== "string") return [];
    const allergy = value.trim();
    const key = allergy.toLocaleLowerCase();
    if (!allergy || key === "none" || seen.has(key)) return [];
    seen.add(key);
    return [allergy];
  });
}

export function toggleAllergySelection(current: string[], choice: string): string[] {
  if (choice.trim().toLocaleLowerCase() === "none") return [];
  const normalized = normalizeAllergies(current);
  const selected = normalized.some(
    (allergy) => allergy.toLocaleLowerCase() === choice.trim().toLocaleLowerCase()
  );
  return selected
    ? normalized.filter(
        (allergy) => allergy.toLocaleLowerCase() !== choice.trim().toLocaleLowerCase()
      )
    : normalizeAllergies([...normalized, choice]);
}

export function normalizeDisplayName(value: string): string | null {
  const name = value.trim();
  return name || null;
}

export function onboardingDraftStorageKey(scope: string): string {
  return `${ONBOARDING_DRAFT_PREFIX}:${scope}`;
}

export function preferenceStorageKey(scope: string): string {
  return `${PREFERENCES_PREFIX}:${scope}`;
}

export function synchronizeIdentityScope(identity: IdentityScope): void {
  if (typeof window !== "undefined") {
    try {
      for (const key of ["fuelwell-coach-chat-v1", "fuelwell-goal-plan-v1", "fuelwell-integration-summary-v1"]) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Storage may be disabled. These ambiguous keys are never read.
    }
  }
  resetMealPlanForIdentity(identity);
  resetDayLogForIdentity(identity);
  resetWorkoutLogForIdentity(identity);
  resetBodyLogForIdentity(identity);
  resetGroceryListForIdentity(identity);
}

function deviceDataMatcher(userId: string, reason: IdentityClearReason) {
  const prefixes = [
    ...WORKOUT_DEVICE_PREFIXES.map((prefix) => `${prefix}:${userId}:`),
    sessionStorageKey(userId, ""),
    `${MEAL_TRAY_STORAGE_PREFIX}:${userId}:`,
  ];
  const exact = [coachSentKey(userId), recentAddsKey(userId)];
  if (reason === "account-deleted") {
    prefixes.push(recoveryStorageKey(userId, ""));
    exact.push(waistKey(userId), firstDayKey(userId));
  }
  return (key: string) => exact.includes(key) || prefixes.some((prefix) => key.startsWith(prefix));
}

export function clearUserScopedIdentityCaches(
  userId: string,
  reason: IdentityClearReason = "sign-out",
): void {
  synchronizeIdentityScope({ mode: "anonymous" });
  if (typeof window === "undefined") return;
  const isDeviceData = deviceDataMatcher(userId, reason);
  try {
    window.localStorage.removeItem(onboardingDraftStorageKey(userId));
    window.localStorage.removeItem(preferenceStorageKey(userId));
    const healthPrefixes = USER_HEALTH_CACHE_PREFIXES.map(
      (prefix) => `${prefix}:${userId}:`,
    );
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index);
      if (key && (healthPrefixes.some((prefix) => key.startsWith(prefix)) || isDeviceData(key))) {
        window.localStorage.removeItem(key);
      }
    }
    clearCoachChatForUser(userId);
    clearMealPlanCacheForUser(userId);
    clearGoalContextForUser(userId);
  } catch {
    // Cache cleanup must never prevent sign-out.
  }
  forgetDeviceState(isDeviceData);
  if (reason === "account-deleted") forgetRecoveryEntries(isDeviceData);
}

function persistedValuesMatch(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected) || (expected !== null && typeof expected === "object")) {
    return JSON.stringify(sortObjectKeys(actual)) === JSON.stringify(sortObjectKeys(expected));
  }
  return Object.is(actual, expected);
}

function sortObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObjectKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, sortObjectKeys(item)])
  );
}

const TARGET_COLUMNS = {
  calorie_target: "calories", protein_target: "protein", carbs_target: "carbs", fat_target: "fat",
} as const;

// The signed-in member's database role cannot write these columns (migration
// 20261203130000). They are saved by the server, which asks for confirmation
// before a high-impact change and records every change with its history.
export const SERVER_SAVED_PROFILE_COLUMNS = [
  "calorie_target", "protein_target", "carbs_target", "fat_target", "onboarding_complete",
] as const;

// A null token means the confirmation was raised in preview, where nothing is signed.
export type GoalChangeConfirmation = {
  token: string | null;
  expiresAt: string | null;
  summary: string;
  changes: string[];
  targets: MacroTargets;
};

export class GoalChangeConfirmationRequiredError extends Error {
  constructor(readonly confirmation: GoalChangeConfirmation) {
    // Shown as is by callers with no confirmation step of their own.
    super("This is a large change to your daily targets, so it needs your confirmation. Open Settings, then Health profile, to review and confirm it.");
    this.name = "GoalChangeConfirmationRequiredError";
  }
}

async function saveDailyTargets(userId: string, targets: MacroTargets, completeOnboarding: boolean, confirmationToken?: string) {
  const response = await fetch("/api/user-state/goal-context", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      expectedUserId: userId, profileTargets: targets,
      ...(completeOnboarding ? { completeOnboarding } : {}), ...(confirmationToken ? { confirmationToken } : {}),
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 409 && body.confirmationRequired === true) {
    throw new GoalChangeConfirmationRequiredError({
      token: body.confirmationToken, expiresAt: body.expiresAt, summary: body.summary,
      changes: Array.isArray(body.changes) ? body.changes : [], targets,
    });
  }
  if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "Your daily targets could not be saved.");
  assertAuthenticatedResponseOwner(body, userId);
}

export async function updateProfileAndVerify(
  client: ProfileUpdateClient,
  userId: string,
  values: Record<string, unknown>,
  verify: Record<string, unknown> = values,
  goalChangeConfirmationToken?: string
): Promise<Record<string, unknown>> {
  const targetColumns = Object.keys(TARGET_COLUMNS) as Array<keyof typeof TARGET_COLUMNS>;
  if (SERVER_SAVED_PROFILE_COLUMNS.some((column) => column in values)) {
    if (!targetColumns.every((column) => typeof values[column] === "number")) {
      throw new Error("Daily targets must be saved together.");
    }
    // The server marks onboarding complete in the same write as the targets it ends with.
    if ("onboarding_complete" in values && values.onboarding_complete !== true) {
      throw new Error("Onboarding can only be marked complete.");
    }
    await saveDailyTargets(
      userId,
      Object.fromEntries(targetColumns.map((column) => [TARGET_COLUMNS[column], values[column]])) as MacroTargets,
      values.onboarding_complete === true,
      goalChangeConfirmationToken
    );
    const serverSaved: readonly string[] = SERVER_SAVED_PROFILE_COLUMNS;
    values = Object.fromEntries(Object.entries(values).filter(([column]) => !serverSaved.includes(column)));
  }
  const columns = Array.from(new Set(["id", ...Object.keys(verify)])).join(", ");
  const { data, error } = await client
    .from("profiles")
    .update(values)
    .eq("id", userId)
    .select(columns)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Your profile could not be verified after saving.");

  const mismatch = Object.entries(verify).find(
    ([key, expected]) => !persistedValuesMatch(data[key], expected)
  );
  if (mismatch) {
    throw new Error(`Your saved ${mismatch[0].replaceAll("_", " ")} could not be verified.`);
  }

  return data;
}
