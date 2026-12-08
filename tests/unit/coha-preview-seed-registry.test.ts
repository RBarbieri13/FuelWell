// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { buildActivityLog, daySteps } from "@/components/daily-detail/activity-log";
import { resolveActivitySource } from "@/components/daily-detail/activity-source";
import { mergeRecoveryInputs } from "@/components/movement/use-readiness";
import { SAMPLE_TARGETS, todayIsoDate } from "@/lib/fuelwell-data";
import { previewSampleWeightSeries } from "@/lib/latest-weight";
import { previewDayView } from "@/lib/nutrition-day-view";
import { PREVIEW_COMPLETED_STORAGE_KEY } from "@/lib/preview-onboarding";
import { PREVIEW_KIND_STORAGE_KEY, isNewPreviewUser } from "@/lib/preview-user-kind";
import { previewSeedFor, previewYesterdaySeed } from "@/lib/use-day-log";
import { previewGoalSeed } from "@/lib/use-goal-context";
import { previewGroceryItems } from "@/lib/use-grocery-list";
import { previewPlanDays } from "@/lib/use-meal-plan";
import { activityWeek } from "@/lib/workout-history";

/**
 * Every place a preview store or screen starts from sample data, called the way the app
 * calls it. Lead decision A: a new preview user gets none of it. A new seed site must be
 * added here, or the source scan below fails.
 */
const today = todayIsoDate();
/** A Thursday, so the week has past days whatever day the suite runs. */
const midWeek = "2026-12-03";
const previewSource = () =>
  resolveActivitySource({
    preview: true,
    owner: null,
    persistence: { mode: "preview", userId: null },
    workouts: [],
    newPreviewUser: isNewPreviewUser(),
  });

const SEEDS: { name: string; files: string[]; sampled: () => boolean }[] = [
  { name: "day log today", files: ["src/lib/use-day-log.ts"], sampled: () => previewSeedFor(today).length > 0 },
  { name: "day log yesterday", files: ["src/lib/use-day-log.ts"], sampled: () => previewYesterdaySeed(today).length > 0 },
  { name: "grocery list", files: ["src/lib/use-grocery-list.ts"], sampled: () => previewGroceryItems().length > 0 },
  { name: "meal plan week", files: ["src/lib/use-meal-plan.ts"], sampled: () => previewPlanDays().some((day) => Object.keys(day).length > 0) && previewPlanDays().length > 0 },
  {
    name: "goal plan targets",
    files: ["src/lib/use-goal-context.ts"],
    sampled: () => JSON.stringify(previewGoalSeed()).includes(`"calories":${SAMPLE_TARGETS.calories}`),
  },
  {
    name: "weight series",
    files: ["src/lib/latest-weight.ts", "src/lib/progress-view.ts"],
    sampled: () => (previewSampleWeightSeries(today)?.length ?? 0) > 0,
  },
  {
    name: "activity log and sample walk",
    files: ["src/components/daily-detail/activity-log.ts", "src/components/daily-detail/activity-source.ts"],
    sampled: () => buildActivityLog(previewSource()).length > 0 || daySteps(previewSource()) !== null,
  },
  {
    name: "movement week",
    files: ["src/lib/workout-history.ts", "src/components/movement/timeline-view.tsx"],
    sampled: () => activityWeek(midWeek, {}, previewSource().includeSamples).some((day) => day.minutes > 0),
  },
  {
    name: "recovery check-in",
    files: ["src/components/movement/use-readiness.ts", "src/lib/recovery.ts"],
    sampled: () =>
      mergeRecoveryInputs({ sampleUser: !isNewPreviewUser(), today: null, yesterday: null, waterMl: undefined }).sample,
  },
  {
    name: "nutrition and daily review week",
    files: ["src/lib/nutrition-day-view.ts", "src/components/daily-detail/sample-history.ts", "src/components/daily-detail/use-day-view.ts"],
    sampled: () => {
      const view = previewDayView(midWeek, midWeek, [], SAMPLE_TARGETS, { history: !isNewPreviewUser() });
      return view.week.days.some((day) => day.status !== "none");
    },
  },
];

/**
 * Files that name sample data without seeding a preview store, each with why. Anything
 * else that names it must be in SEEDS.
 */
const NOT_A_STORE_SEED: Record<string, string> = {
  "src/lib/fuelwell-data.ts": "defines SAMPLE_MEALS and SAMPLE_TARGETS",
  "src/lib/preview-session.ts": "defines the sample user and the server's sample day stand-in",
  "src/lib/preview-user-kind.ts": "the previewSeed gate itself",
  "src/components/progress/sample-history.ts": "defines the sample history days",
  "src/components/progress/calories-chart.tsx": "SAMPLE_BAR is a style for bars already marked sample",
  "src/app/app/progress/progress-client.tsx": "sample weights, body and goal behind sampleUser = preview && !newUser",
  "src/app/app/dashboard/dashboard-client.tsx": "sample week rings behind weekHistory.kind, sample only for the sample user",
  "src/app/app/coach/page.tsx": "SAMPLE_USER profile for the sample user only; a new user reads setup answers",
  "src/app/api/coach/audit/route.ts": "SAMPLE_USER.id is the preview audit scope, not data",
  "src/app/api/coach/turn/route.ts": "SAMPLE_USER.id is the preview identity, not data",
  "src/lib/coach/history.ts": "labelled sample history for the sample user only; members read their own days, a new preview user none",
  "src/app/app/settings/page.tsx": "SAMPLE_USER weight in the sample user's form only; a new preview user's frame gets no sample person (FX1 B6)",
  "src/components/settings/settings-client.tsx": "SAMPLE_TARGETS are what a Targets save compares with for the sample user; a new preview user has none (FX1 B2)",
};

const SEED_PATTERN = /\b(SAMPLE_[A-Z_]+|buildSeed\w*|sampleWeights|sampleHistoryTotals|buildSampleHistory|sampleDayTotals|previewSeed)\b/;
const OFF_LIMITS = ["src/app/(marketing", "src/components/v2", "src/components/marketing", "src/app/(auth)", "src/app/preview", "src/app/ios-preview"];

function sourceFiles(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}

function setKind(kind: "sample" | "new-user") {
  window.localStorage.clear();
  if (kind === "new-user") {
    window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
    window.localStorage.setItem(
      PREVIEW_COMPLETED_STORAGE_KEY,
      JSON.stringify({ completedAt: "2026-12-05T12:00:00Z", data: { goal: "gain", weightLb: 160 }, macros: { calories: 2834, protein: 160, carbs: 300, fat: 90 } }),
    );
  }
}

describe("preview seed registry (lead decision A)", () => {
  beforeEach(() => window.localStorage.clear());

  it.each(SEEDS.map((seed) => [seed.name, seed] as const))("%s seeds the default sample user", (_name, seed) => {
    setKind("sample");
    expect(seed.sampled()).toBe(true);
  });

  it.each(SEEDS.map((seed) => [seed.name, seed] as const))("%s gives a new preview user nothing sampled", (_name, seed) => {
    setKind("new-user");
    expect(seed.sampled()).toBe(false);
  });

  it("gives nothing sampled after the same device switches from the sample user to a new user", () => {
    setKind("sample");
    for (const seed of SEEDS) seed.sampled();
    setKind("new-user");
    expect(SEEDS.filter((seed) => seed.sampled()).map((seed) => seed.name)).toEqual([]);
  });

  it("lists every source file that names sample data", () => {
    const root = process.cwd();
    const covered = new Set([...SEEDS.flatMap((seed) => seed.files), ...Object.keys(NOT_A_STORE_SEED)]);
    const unlisted = sourceFiles(join(root, "src"))
      .map((path) => relative(root, path))
      .filter((path) => !OFF_LIMITS.some((prefix) => path.startsWith(prefix)))
      .filter((path) => SEED_PATTERN.test(readFileSync(path, "utf8")))
      .filter((path) => !covered.has(path));
    expect(unlisted).toEqual([]);
  });
});
