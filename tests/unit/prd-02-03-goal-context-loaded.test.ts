import { afterEach, describe, expect, it, vi } from "vitest";
import { activitySignalNotice } from "@/app/app/activity/timeline-source";
import { buildDefaultGoalPlan, type GoalPlan, type IntegrationDailySummary } from "@/lib/goal-context";

const connected: IntegrationDailySummary = {
  provider: "garmin", status: "connected", date: "2026-12-03", sourceLabel: "Garmin Connect", steps: 8200,
};
const disconnected: IntegrationDailySummary = {
  provider: "garmin", status: "disconnected", date: "2026-12-03", sourceLabel: "Garmin Connect",
};
const plan: GoalPlan = { ...buildDefaultGoalPlan({ goal: "maintain" }), id: "user-a-goal" };
const DISCONNECTED_NOTICE = {
  label: "Disconnected",
  title: "Garmin Connect",
  detail: "No wearable data reaches this timeline. Burns shown here are estimates from what you log.",
};

type Store = typeof import("@/lib/use-goal-context");
type Writers = Parameters<Store["configureGoalContextPersistence"]>[1];

async function signedIn(writers: Partial<Writers> = {}, scope = "user-a") {
  const store = await import("@/lib/use-goal-context");
  store.configureGoalContextPersistence(scope, {
    saveGoalPlan: async (saved) => saved,
    saveIntegrationSummary: async (saved) => saved,
    ...writers,
  });
  return store;
}

// The activity page reads exactly these two snapshot fields.
function notice(store: Store) {
  const snapshot = store.getGoalContextSnapshot();
  return activitySignalNotice(snapshot.integrationSummary, snapshot.integrationLoaded);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("PRD-02.03 goal-context store says whether the connection state has loaded", () => {
  it("is not loaded before any identity is configured, so no notice shows", async () => {
    const store = await import("@/lib/use-goal-context");

    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(false);
    expect(notice(store)).toBeNull();
  });

  it("is not loaded for a signed-in user until the server answers, so the placeholder is not called Disconnected", async () => {
    const store = await signedIn();

    expect(store.getGoalContextSnapshot().integrationSummary.status).toBe("disconnected");
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(false);
    expect(notice(store)).toBeNull();
  });

  it("is loaded and shows no notice once the server answers with a connected signal", async () => {
    const store = await signedIn();
    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: connected }, "user-a");

    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);
    expect(notice(store)).toBeNull();
  });

  it("is loaded and shows Disconnected once the server answers with no connected signal", async () => {
    const store = await signedIn();
    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: disconnected }, "user-a");

    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);
    expect(notice(store)).toEqual(DISCONNECTED_NOTICE);
  });

  it("stays not loaded when the load fails, so the placeholder is not called Disconnected", async () => {
    const store = await signedIn();
    store.reportGoalContextPersistenceError("Unable to load goal context: timeout Refresh to retry.");

    expect(store.getGoalContextSnapshot().persistenceError).toContain("Unable to load goal context");
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(false);
    expect(notice(store)).toBeNull();
  });

  it("ignores an answer for another account", async () => {
    const store = await signedIn();
    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: connected }, "user-b");

    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(false);
    expect(store.getGoalContextSnapshot().integrationSummary.status).toBe("disconnected");
  });

  it("keeps the Disconnected notice after a goal save fails following a good load", async () => {
    const store = await signedIn({ saveGoalPlan: async () => { throw new Error("Goal was not saved."); } });
    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: disconnected }, "user-a");

    await expect(store.setGoalPlan({ ...plan, id: "rejected-goal" })).resolves.toBe(false);

    expect(store.getGoalContextSnapshot().persistenceError).toContain("rolled back");
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);
    expect(notice(store)).toEqual(DISCONNECTED_NOTICE);
  });

  it("keeps the Disconnected notice after an integration save fails following a good load", async () => {
    const store = await signedIn({ saveIntegrationSummary: async () => { throw new Error("Summary was not saved."); } });
    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: disconnected }, "user-a");

    await expect(store.setIntegrationSummary(connected)).resolves.toBe(false);

    expect(store.getGoalContextSnapshot().persistenceError).toContain("rolled back");
    expect(store.getGoalContextSnapshot().integrationSummary.status).toBe("disconnected");
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);
    expect(notice(store)).toEqual(DISCONNECTED_NOTICE);
  });

  it("keeps a connected signal quiet after a save fails following a good load", async () => {
    const store = await signedIn({ saveGoalPlan: async () => { throw new Error("Goal was not saved."); } });
    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: connected }, "user-a");

    await expect(store.setGoalPlan({ ...plan, id: "rejected-goal" })).resolves.toBe(false);

    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);
    expect(notice(store)).toBeNull();
  });

  it("is not loaded again after the account changes or signs out", async () => {
    const store = await signedIn();
    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: connected }, "user-a");
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);

    store.configureGoalContextPersistence("user-b", {
      saveGoalPlan: async (saved) => saved,
      saveIntegrationSummary: async (saved) => saved,
    });
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(false);

    store.hydrateGoalContextFromServer({ goalPlan: plan, integrationSummary: disconnected }, "user-b");
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);

    store.configureSignedOutGoalContext();
    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(false);
    expect(notice(store)).toBeNull();
  });

  it("is loaded at once in the sample preview, which reads its own browser state", async () => {
    vi.stubGlobal("window", {
      location: { host: "localhost:3000" },
      localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
    });
    const store = await import("@/lib/use-goal-context");
    store.configurePreviewGoalContext();

    expect(store.getGoalContextSnapshot().integrationLoaded).toBe(true);
    expect(notice(store)).toEqual(DISCONNECTED_NOTICE);
  });
});
