// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import {
  buildActivityLog,
  calculateFitnessTotals,
  dayActivityInputs,
  dayWorkoutSummary,
} from "@/components/daily-detail/activity-log";
import { resolveActivitySource } from "@/components/daily-detail/activity-source";
import { missingBodyInputs, normalizeProfileInputs, profileInputsFromSetup } from "@/components/settings/settings-client";
import type { WorkoutEntry } from "@/lib/coach/types";
import { SAMPLE_MEALS, SAMPLE_TARGETS, sumMeals, todayIsoDate, type MealRecord } from "@/lib/fuelwell-data";
import { GOAL_LABELS, GOAL_SELECT_OPTIONS, goalLabel } from "@/lib/goal-labels";
import { formatLatestWeight, latestWeight, previewSampleWeightSeries, weighInPoints } from "@/lib/latest-weight";
import { PREVIEW_COMPLETED_STORAGE_KEY, type PreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { PREVIEW_KIND_STORAGE_KEY, isNewPreviewUser } from "@/lib/preview-user-kind";
import { effectiveTargets, todayScore } from "@/lib/today-score";
import { computeDayBudget, previewSeedFor } from "@/lib/use-day-log";
import { previewGoalSeed } from "@/lib/use-goal-context";
import { estimateWorkoutCalories } from "@/lib/workout-estimates";
import { activityWeek } from "@/lib/workout-history";

/**
 * Lead decision B: each figure has one source and every screen reads it. Each block below
 * computes the figure the way each consumer does, for the default sample user and for a
 * new preview user, and checks the consumers read the one source.
 */
const today = todayIsoDate();
const SETUP: PreviewOnboardingOverride = {
  completedAt: "2026-12-05T12:00:00Z",
  data: { displayName: "Jordan", goal: "gain", weightLb: 160, heightIn: 70, dateOfBirth: "1990-05-15", allergies: ["Peanuts"] },
  macros: { calories: 2834, protein: 160, carbs: 300, fat: 90 },
} as unknown as PreviewOnboardingOverride;

type User = { name: string; setUp: () => void; override: PreviewOnboardingOverride | null };
const USERS: User[] = [
  { name: "default sample user", setUp: () => window.localStorage.clear(), override: null },
  {
    name: "new preview user",
    setUp: () => {
      window.localStorage.clear();
      window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
      window.localStorage.setItem(PREVIEW_COMPLETED_STORAGE_KEY, JSON.stringify(SETUP));
    },
    override: SETUP,
  },
];

const source = (workouts: WorkoutEntry[] = []) =>
  resolveActivitySource({
    preview: true,
    owner: null,
    persistence: { mode: "preview", status: "saved", userId: null, error: null },
    workouts,
    newPreviewUser: isNewPreviewUser(),
  });

const read = (path: string) => readFileSync(path, "utf8");

function budgetFor(user: User, meals: MealRecord[]) {
  return computeDayBudget({
    date: today,
    meals,
    totals: sumMeals(meals),
    targets: SAMPLE_TARGETS,
    goalPlan: previewGoalSeed(),
    overrideMacros: user.override?.macros ?? null,
  });
}

beforeEach(() => window.localStorage.clear());

describe.each(USERS)("one figure per screen: $name", (user) => {
  beforeEach(() => user.setUp());

  it("kcal target and kcal left: Today, Daily review, Nutrition, Coach and the score page agree", () => {
    const meals = previewSeedFor(today);
    const budget = budgetFor(user, meals);
    const beforeLoad = effectiveTargets(SAMPLE_TARGETS, user.override);
    expect(budget.targets.calories).toBe(beforeLoad.calories);
    expect(budget.targets.calories).toBe(user.override ? 2834 : SAMPLE_TARGETS.calories);
    expect(budget.remaining.calories).toBe(Math.max(0, budget.targets.calories - sumMeals(meals).calories));
    for (const consumer of [
      "src/app/app/dashboard/dashboard-client.tsx",
      "src/components/daily-detail/use-day-view.ts",
      "src/components/daily-detail/nutrition-detail.tsx",
      "src/lib/today-score.ts",
      "src/app/app/coach/page.tsx",
    ]) {
      expect(read(consumer), consumer).toContain("useDayBudget");
    }
    expect(read("src/components/daily-detail/detail-surfaces.tsx")).toContain("useClientDay");
  });

  it("Health Score: Today's card and the score page score the same day against the same targets", () => {
    const meals = previewSeedFor(today);
    const targets = budgetFor(user, meals).targets;
    const input = { liveMeals: meals, mode: "preview" as const, serverMeals: [], targets };
    const today1 = todayScore(input);
    const scorePage = todayScore({ ...input, targets: effectiveTargets(SAMPLE_TARGETS, user.override) });
    expect(scorePage.healthScore).toBe(today1.healthScore);
    expect(read("src/app/app/dashboard/dashboard-client.tsx")).toContain("useTodayScore");
    expect(read("src/components/daily-detail/score-detail.tsx")).toContain("useTodayScore");
  });

  it("meal counts: every screen counts the same meals", () => {
    const meals = previewSeedFor(today);
    expect(todayScore({ liveMeals: meals, mode: "preview", serverMeals: [], targets: SAMPLE_TARGETS }).mealCount).toBe(meals.length);
    expect(meals.length).toBe(user.override ? 0 : SAMPLE_MEALS.length);
  });

  it("weight: latest weigh-in, one decimal, in the member's unit, everywhere", () => {
    const sample = previewSampleWeightSeries(today);
    const setupLb = user.override ? Number(user.override.data?.weightLb) : null;
    const before = latestWeight({ weighIns: [], sampleSeries: sample, setupLb });
    if (user.override) {
      expect(before?.origin).toBe("setup");
      expect(before && formatLatestWeight(before, "kg")).toBe("72.6 kg");
      expect(profileInputsFromSetup(user.override.data).weightLb).toBe(160);
    } else {
      expect(before?.origin).toBe("sample");
    }
    const weighIn = weighInPoints([{ date: today, weightKg: 81.4 } as never]);
    const after = latestWeight({ weighIns: weighIn, sampleSeries: sample, setupLb });
    expect(after).toMatchObject({ kg: 81.4, origin: "weigh-in", date: today });
    expect(after && formatLatestWeight(after, "kg")).toBe("81.4 kg");
    expect(after && formatLatestWeight(after, "lb")).toBe("179.5 lb");
    for (const consumer of [
      "src/app/app/dashboard/dashboard-client.tsx",
      "src/app/app/progress/progress-client.tsx",
      "src/app/app/profile/profile-client.tsx",
      "src/components/settings/settings-client.tsx",
      "src/components/workouts/log-activity-card.tsx",
      "src/components/movement/totals-view.tsx",
      "src/components/movement/timeline-view.tsx",
      "src/components/workouts/workouts-view.tsx",
    ]) {
      expect(read(consumer), consumer).toContain("useLatestWeight");
    }
  });

  it("steps, active minutes and this week: Today, Daily review, Movement and Workouts read one activity source", () => {
    const walk = { id: "w1", name: "Walking", category: "Cardio", durationMin: 30, calories: 120, loggedAt: `${today}T09:00:00`, source: "manual_activity" } as WorkoutEntry;
    const activity = source([walk]);
    const log = buildActivityLog(activity);
    const done = log.filter((record) => record.source !== "Planned");
    expect(dayActivityInputs(activity).minutes).toBe(calculateFitnessTotals(log).minutes);
    expect(dayActivityInputs(activity).count).toBe(done.length);
    expect(dayWorkoutSummary(activity)).toContain(done.length > 1 ? `${done.length - 1} more` : "Walking");
    const week = activityWeek(today, { [today]: [walk] }, activity.includeSamples);
    expect(week.find((day) => day.isToday)?.minutes).toBe(30);
    expect(activity.includeSamples).toBe(!user.override);
    expect(read("src/components/workouts/workouts-view.tsx")).toContain("activityWeek(");
    expect(read("src/components/movement/timeline-view.tsx")).toContain("activityWeek(");
    expect(read("src/app/app/dashboard/dashboard-client.tsx")).toContain("dayWorkoutSummary(");
  });

  it("goal label: setup's labels on Settings, Profile, Coach and setup", () => {
    expect(GOAL_SELECT_OPTIONS.map(([, label]) => label)).toEqual(Object.values(GOAL_LABELS));
    expect(goalLabel("lose")).toBe("Lose weight");
    expect(goalLabel(user.override?.data?.goal ?? "lose")).toBe(user.override ? "Gain weight" : "Lose weight");
    expect(read("src/app/app/onboarding/page.tsx")).toContain("GOAL_LABELS.lose");
    expect(read("src/app/app/profile/profile-client.tsx")).toContain("goalLabel(");
    expect(read("src/app/app/coach/page.tsx")).toContain("GOAL_LABELS");
    expect(read("src/components/settings/settings-client.tsx")).toContain("GOAL_SELECT_OPTIONS");
  });
});

describe("no made-up body figures reach a member (C)", () => {
  it("a member with no weight on record gets no burn estimate", () => {
    expect(estimateWorkoutCalories({ met: 3.5, minutes: 30, weightKg: undefined })).toBeUndefined();
    expect(estimateWorkoutCalories({ met: 3.5, minutes: 30, weightKg: 70 })).toBeGreaterThan(0);
  });

  it("a member's empty profile columns stay empty and block a target save", () => {
    const inputs = normalizeProfileInputs({ weightLb: undefined, heightIn: Number.NaN, dateOfBirth: undefined } as never);
    expect(inputs.weightLb).toBe(0);
    expect(inputs.heightIn).toBe(0);
    expect(missingBodyInputs(inputs)).toEqual(["weight", "height", "date of birth"]);
  });
});
