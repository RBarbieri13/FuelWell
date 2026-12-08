"use client";

import { useSyncExternalStore } from "react";
import {
  buildDefaultGoalPlan,
  buildPreviewGarminSummary,
  type GoalPlan,
  type IntegrationDailySummary,
} from "@/lib/goal-context";
import { SAMPLE_TARGETS, todayIsoDate, type MacroTargets } from "@/lib/fuelwell-data";
import { readPreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { previewIdentityKey, previewSeed } from "@/lib/preview-user-kind";

type GoalStored = { plan: GoalPlan };
type IntegrationStored = { summary: IntegrationDailySummary };
type GoalWriter = (plan: GoalPlan) => Promise<GoalPlan>;
type IntegrationWriter = (summary: IntegrationDailySummary) => Promise<IntegrationDailySummary>;
type StoreMode = "preview" | "signed-in" | "signed-out" | "not-loaded";

const GOAL_KEY_PREFIX = "fuelwell-goal-plan-v1";
const INTEGRATION_KEY_PREFIX = "fuelwell-integration-summary-v1";
const GOAL_CONTEXT_PREVIEW_SCOPE = "preview";

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function goalPlanStorageKey(scope: string): string {
  return `${GOAL_KEY_PREFIX}:${scope}`;
}

export function integrationSummaryStorageKey(scope: string): string {
  return `${INTEGRATION_KEY_PREFIX}:${scope}`;
}

function disconnectedIntegrationSummary(): IntegrationDailySummary {
  return {
    provider: "garmin",
    status: "disconnected",
    date: todayIsoDate(),
    sourceLabel: "Garmin Connect",
    note: "Connect Garmin to use activity, sleep, and recovery context in meal guidance.",
  };
}

/** The sample user keeps the shared preview keys; a new user's plan and device summary are kept apart. */
function previewStorageScope() {
  return previewIdentityKey() === "preview" ? GOAL_CONTEXT_PREVIEW_SCOPE : "preview-new";
}

/** A new preview user's plan comes from their setup answers, never the sample targets. */
function setupGoalPlan(): GoalPlan {
  const override = readPreviewOnboardingOverride();
  const macros = override?.macros;
  const targets: MacroTargets | undefined =
    macros?.calories && macros.protein && macros.carbs && macros.fat
      ? { calories: macros.calories, protein: macros.protein, carbs: macros.carbs, fat: macros.fat }
      : undefined;
  return buildDefaultGoalPlan({ goal: override?.data?.goal || undefined, targets });
}

export function previewGoalSeed(): GoalPlan {
  return previewSeed(() => buildDefaultGoalPlan({ goal: "lose", targets: SAMPLE_TARGETS }), setupGoalPlan());
}

function previewGoal(): GoalPlan {
  return readJson<GoalStored>(goalPlanStorageKey(previewStorageScope()))?.plan ?? previewGoalSeed();
}

function previewIntegration(): IntegrationDailySummary {
  return readJson<IntegrationStored>(integrationSummaryStorageKey(previewStorageScope()))?.summary ??
    disconnectedIntegrationSummary();
}

let mode: StoreMode = "signed-out";
let activeScope = "signed-out";
let acknowledgedGoal = buildDefaultGoalPlan({ goal: "lose" });
let acknowledgedIntegration = disconnectedIntegrationSummary();
let goalPlan = acknowledgedGoal;
let integrationSummary = acknowledgedIntegration;
let persistenceError: string | null = null;
// False while integrationSummary is still the disconnected placeholder of an
// identity whose stored state has not been read.
let integrationLoaded = false;
// False while goalPlan is a placeholder and not a plan read for this identity.
let goalPlanLoaded = false;
let goalWriter: GoalWriter | null = null;
let integrationWriter: IntegrationWriter | null = null;
let identityGeneration = 0;
const goalPending: Array<{
  value: GoalPlan;
  resolve: (saved: boolean) => void;
  generation: number;
  scope: string;
}> = [];
const integrationPending: Array<{
  value: IntegrationDailySummary;
  resolve: (saved: boolean) => void;
  generation: number;
  scope: string;
}> = [];
let goalProcessing = false;
let integrationProcessing = false;
let storeSnapshot: {
  goalPlan: GoalPlan;
  integrationSummary: IntegrationDailySummary;
  persistenceError: string | null;
  integrationLoaded: boolean;
  goalPlanLoaded: boolean;
  pending: boolean;
} = {
  goalPlan,
  integrationSummary,
  persistenceError,
  integrationLoaded,
  goalPlanLoaded,
  pending: false,
};
// Hydration must render what the server rendered: the not-yet-loaded placeholder, whatever the
// client store already holds from an earlier page.
const serverStoreSnapshot = storeSnapshot;
const listeners = new Set<() => void>();

function notify() {
  storeSnapshot = {
    goalPlan,
    integrationSummary,
    persistenceError,
    integrationLoaded,
    goalPlanLoaded,
    pending: goalProcessing || integrationProcessing || goalPending.length > 0 || integrationPending.length > 0,
  };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function persistPreviewGoal(plan: GoalPlan) {
  try {
    window.localStorage.setItem(
      goalPlanStorageKey(previewStorageScope()),
      JSON.stringify({ plan } satisfies GoalStored),
    );
  } catch {
    // Preview remains usable without storage.
  }
}

function persistPreviewIntegration(summary: IntegrationDailySummary) {
  try {
    window.localStorage.setItem(
      integrationSummaryStorageKey(previewStorageScope()),
      JSON.stringify({ summary } satisfies IntegrationStored),
    );
  } catch {
    // Preview remains usable without storage.
  }
}

async function processGoals() {
  if (goalProcessing || mode !== "signed-in" || !goalWriter) return;
  goalProcessing = true;
  notify();
  while (goalPending.length > 0 && mode === "signed-in" && goalWriter) {
    const operation = goalPending[0];
    const operationWriter = goalWriter;
    try {
      const saved = await operationWriter(operation.value);
      if (
        operation.generation !== identityGeneration ||
        operation.scope !== activeScope ||
        goalPending[0] !== operation
      ) break;
      acknowledgedGoal = saved;
      persistenceError = null;
      goalPending.shift();
      operation.resolve(true);
    } catch (error) {
      if (
        operation.generation !== identityGeneration ||
        operation.scope !== activeScope ||
        goalPending[0] !== operation
      ) break;
      goalPending.shift();
      persistenceError = error instanceof Error
        ? `${error.message} Your goal change was rolled back. Try again.`
        : "Your goal change was rolled back. Try again.";
      operation.resolve(false);
    }
    goalPlan = goalPending.at(-1)?.value ?? acknowledgedGoal;
    notify();
  }
  goalProcessing = false;
  notify();
  if (goalPending.length > 0) void processGoals();
}

async function processIntegrations() {
  if (integrationProcessing || mode !== "signed-in" || !integrationWriter) return;
  integrationProcessing = true;
  notify();
  while (integrationPending.length > 0 && mode === "signed-in" && integrationWriter) {
    const operation = integrationPending[0];
    const operationWriter = integrationWriter;
    try {
      const saved = await operationWriter(operation.value);
      if (
        operation.generation !== identityGeneration ||
        operation.scope !== activeScope ||
        integrationPending[0] !== operation
      ) break;
      acknowledgedIntegration = saved;
      persistenceError = null;
      integrationPending.shift();
      operation.resolve(true);
    } catch (error) {
      if (
        operation.generation !== identityGeneration ||
        operation.scope !== activeScope ||
        integrationPending[0] !== operation
      ) break;
      integrationPending.shift();
      persistenceError = error instanceof Error
        ? `${error.message} Your integration change was rolled back. Try again.`
        : "Your integration change was rolled back. Try again.";
      operation.resolve(false);
    }
    integrationSummary = integrationPending.at(-1)?.value ?? acknowledgedIntegration;
    notify();
  }
  integrationProcessing = false;
  notify();
  if (integrationPending.length > 0) void processIntegrations();
}

export function setGoalPlan(plan: GoalPlan): Promise<boolean> {
  if (mode === "preview") {
    acknowledgedGoal = plan;
    goalPlan = plan;
    persistenceError = null;
    persistPreviewGoal(plan);
    notify();
    return Promise.resolve(true);
  }
  if (mode !== "signed-in" || !goalWriter) {
    persistenceError = mode === "not-loaded"
      ? "Your goal plan did not load, so this change was not saved. Refresh to retry."
      : "Sign in again before changing your goal plan.";
    notify();
    return Promise.resolve(false);
  }
  const result = new Promise<boolean>((resolve) => goalPending.push({
    value: plan,
    resolve,
    generation: identityGeneration,
    scope: activeScope,
  }));
  goalPlan = plan;
  persistenceError = null;
  notify();
  void processGoals();
  return result;
}

export function setIntegrationSummary(summary: IntegrationDailySummary): Promise<boolean> {
  if (mode === "preview") {
    acknowledgedIntegration = summary;
    integrationSummary = summary;
    persistenceError = null;
    persistPreviewIntegration(summary);
    notify();
    return Promise.resolve(true);
  }
  if (mode !== "signed-in" || !integrationWriter) {
    persistenceError = mode === "not-loaded"
      ? "Your activity connection did not load, so this change was not saved. Refresh to retry."
      : "Sign in again before changing integration data.";
    notify();
    return Promise.resolve(false);
  }
  const result = new Promise<boolean>((resolve) => integrationPending.push({
    value: summary,
    resolve,
    generation: identityGeneration,
    scope: activeScope,
  }));
  integrationSummary = summary;
  persistenceError = null;
  notify();
  void processIntegrations();
  return result;
}

export function enablePreviewGarminSummary() {
  return setIntegrationSummary(buildPreviewGarminSummary(todayIsoDate()));
}

export function disconnectIntegrationSummary() {
  return setIntegrationSummary(disconnectedIntegrationSummary());
}

export function getGoalContextSnapshot() {
  return storeSnapshot;
}

export function configurePreviewGoalContext() {
  identityGeneration += 1;
  mode = "preview";
  activeScope = GOAL_CONTEXT_PREVIEW_SCOPE;
  goalWriter = null;
  integrationWriter = null;
  goalPending.splice(0).forEach((operation) => operation.resolve(false));
  integrationPending.splice(0).forEach((operation) => operation.resolve(false));
  acknowledgedGoal = previewGoal();
  acknowledgedIntegration = previewIntegration();
  goalPlan = acknowledgedGoal;
  integrationSummary = acknowledgedIntegration;
  persistenceError = null;
  integrationLoaded = true;
  goalPlanLoaded = true;
  notify();
}

function configureWithoutAccount(nextMode: "signed-out" | "not-loaded", notice: string | null) {
  identityGeneration += 1;
  mode = nextMode;
  activeScope = nextMode;
  goalWriter = null;
  integrationWriter = null;
  goalPending.splice(0).forEach((operation) => operation.resolve(false));
  integrationPending.splice(0).forEach((operation) => operation.resolve(false));
  acknowledgedGoal = buildDefaultGoalPlan({ goal: "lose" });
  acknowledgedIntegration = disconnectedIntegrationSummary();
  goalPlan = acknowledgedGoal;
  integrationSummary = acknowledgedIntegration;
  persistenceError = notice;
  integrationLoaded = false;
  goalPlanLoaded = false;
  notify();
}

export function configureSignedOutGoalContext() {
  configureWithoutAccount("signed-out", null);
}

// The account could not be confirmed, which is not the same as signed out:
// nothing was read, so the placeholder plan is nobody's and an edit is refused
// without asking for a new sign-in.
export function configureGoalContextNotLoaded(notice: string) {
  configureWithoutAccount("not-loaded", notice);
}

export function configureGoalContextPersistence(
  scope: string,
  writers: { saveGoalPlan: GoalWriter; saveIntegrationSummary: IntegrationWriter },
) {
  identityGeneration += 1;
  mode = "signed-in";
  activeScope = scope;
  goalWriter = writers.saveGoalPlan;
  integrationWriter = writers.saveIntegrationSummary;
  goalPending.splice(0).forEach((operation) => operation.resolve(false));
  integrationPending.splice(0).forEach((operation) => operation.resolve(false));
  acknowledgedGoal = buildDefaultGoalPlan({ goal: "lose" });
  acknowledgedIntegration = disconnectedIntegrationSummary();
  goalPlan = acknowledgedGoal;
  integrationSummary = acknowledgedIntegration;
  persistenceError = null;
  integrationLoaded = false;
  goalPlanLoaded = false;
  notify();
}

export function hydrateGoalContextFromServer(values: {
  goalPlan: GoalPlan;
  integrationSummary: IntegrationDailySummary;
}, expectedScope?: string) {
  if (mode !== "signed-in" || (expectedScope && expectedScope !== activeScope)) return;
  acknowledgedGoal = values.goalPlan;
  acknowledgedIntegration = values.integrationSummary;
  goalPlan = goalPending.at(-1)?.value ?? acknowledgedGoal;
  integrationSummary = integrationPending.at(-1)?.value ?? acknowledgedIntegration;
  persistenceError = null;
  integrationLoaded = true;
  goalPlanLoaded = true;
  notify();
}

export function acknowledgeGoalPlanFromServer(plan: GoalPlan) {
  acknowledgedGoal = plan;
  goalPlan = goalPending.at(-1)?.value ?? plan;
  notify();
}

export function acknowledgeIntegrationSummaryFromServer(summary: IntegrationDailySummary) {
  acknowledgedIntegration = summary;
  integrationSummary = integrationPending.at(-1)?.value ?? summary;
  notify();
}

export function reportGoalContextPersistenceError(message: string) {
  persistenceError = message;
  notify();
}

export function setGoalContextScope(scope: string) {
  if (scope === GOAL_CONTEXT_PREVIEW_SCOPE) configurePreviewGoalContext();
  else activeScope = scope;
}

export function clearGoalContextForUser(userId: string) {
  if (typeof window !== "undefined") {
    try {
      // Remove legacy user-scoped cache. Authenticated state never loads it.
      window.localStorage.removeItem(goalPlanStorageKey(userId));
      window.localStorage.removeItem(integrationSummaryStorageKey(userId));
    } catch {
      // Cache cleanup must never prevent sign-out.
    }
  }
  if (activeScope === userId) configureSignedOutGoalContext();
}

export function useGoalContextStore() {
  const current = useSyncExternalStore(subscribe, () => storeSnapshot, () => serverStoreSnapshot);
  return {
    ...current,
    setGoalPlan,
    setIntegrationSummary,
    enablePreviewGarminSummary,
    disconnectIntegrationSummary,
  };
}
