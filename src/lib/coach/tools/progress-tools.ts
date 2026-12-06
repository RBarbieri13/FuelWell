import { z } from "zod";
import { registerTools } from "../registry";
import { buildScoreContributors, calculateHealthScore } from "@/lib/fuelwell-data";
import { loggedAverages, macroHistory } from "../history";
import type { BodyLogEntry, CoachDaySnapshot, CoachToolDef } from "../types";

/** Preserves the schema generic so `input` is typed inside `run`. */
function defineTool<S extends z.ZodTypeAny>(def: CoachToolDef<S>): CoachToolDef {
  return def as unknown as CoachToolDef;
}

/**
 * Progress & body-log tools: health score, macro/weight history, energy
 * balance, and quick body-log writes (weight, mood, water).
 *
 * History reads come from ctx.history (see ../history): a member's own logged
 * days, the labelled sample history for the sample user, or nothing.
 */

const LB_TO_KG = 0.45359237;

const ACTIVITY_MULTIPLIERS: Record<string, number> = {
  sedentary: 1.2,
  light: 1.375,
  lightly_active: 1.375,
  moderate: 1.55,
  moderately_active: 1.55,
  active: 1.725,
  very_active: 1.725,
  athlete: 1.9,
};

/** The latest weigh-in, else the weight given in setup; null when neither exists. */
function latestWeightKg(snapshot: Pick<CoachDaySnapshot, "bodyLog" | "profile">): number | null {
  const weighIn = snapshot.bodyLog
    .filter((entry) => typeof entry.weightKg === "number" && entry.weightKg > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)?.weightKg;
  const weightKg = weighIn ?? snapshot.profile.weightKg;
  return typeof weightKg === "number" && weightKg > 0 ? weightKg : null;
}

/** Null without the member's own weight and height: no burn is estimated from made-up figures. */
function estimateDailyBurn(snapshot: Pick<CoachDaySnapshot, "bodyLog" | "profile">) {
  const weightKg = latestWeightKg(snapshot);
  const heightCm = snapshot.profile.heightCm;
  if (weightKg === null || !(typeof heightCm === "number" && heightCm > 0)) return null;
  const assumptions: string[] = [];

  // Mifflin-St Jeor BMR. Profile has no age or sex: assume age 35 and use the
  // midpoint of the male (+5) and female (-161) constants (-78).
  const age = 35;
  assumptions.push("Age not in profile; assumed 35.");
  assumptions.push("Sex not in profile; used midpoint of Mifflin-St Jeor male/female constants.");
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age - 78;

  const activityLevel = snapshot.profile.activityLevel;
  const levelKey = (activityLevel ?? "").toLowerCase().replace(/\s+/g, "_");
  const multiplier = ACTIVITY_MULTIPLIERS[levelKey] ?? 1.375;
  if (ACTIVITY_MULTIPLIERS[levelKey] === undefined) {
    assumptions.push(
      activityLevel
        ? `Unrecognized activity level "${activityLevel}"; used 1.375 (light).`
        : "Activity level not in profile; used 1.375 (light)."
    );
  } else {
    assumptions.push(`Activity multiplier ${multiplier} from level "${activityLevel}".`);
  }

  return { dailyBurnKcal: Math.round(bmr * multiplier), assumptions };
}

registerTools([
  defineTool({
    name: "get_health_score",
    description:
      "Get today's FuelWell health score (0-100 or null when no meals are logged) with its nutrition/activity/recovery contributors. Use when the user asks how they're doing overall or about their score.",
    schema: z.object({
      detail: z
        .boolean()
        .optional()
        .describe("Set true to include each contributor's detail text and suggested next action."),
    }),
    run: (input, ctx) => {
      const { totals, targets, meals } = ctx.snapshot;
      const contributors = buildScoreContributors(totals, targets, meals.length);
      const score = calculateHealthScore(contributors);
      return {
        persisted: false,
        modelResult: {
          score,
          contributors: contributors.map((c) => ({
            key: c.key,
            score: c.score,
            status: c.status,
            ...(input.detail ? { detail: c.detail, nextAction: c.nextAction } : {}),
          })),
        },
        artifact: {
          id: ctx.newArtifactId(),
          type: "health_score",
          score,
          contributors: contributors.map((c) => ({
            key: c.key,
            label: c.label,
            score: c.score,
            status: c.status,
            detail: c.detail,
            nextAction: c.nextAction,
          })),
          compact: true,
        },
      };
    },
  }),
  defineTool({
    name: "get_macro_history",
    description:
      "Get the user's daily calories/protein/carbs/fat for the last 7, 14, or 30 days. Only days the user logged are included; a day with nothing logged is absent, not zero. Averages count logged days only. In sample mode the sample user's unlogged days are sample history, flagged sample.",
    schema: z.object({
      window: z.enum(["7d", "14d", "30d"]).describe("History window to chart: 7, 14, or 30 days ending today."),
    }),
    run: async (input, ctx) => {
      const windowDays = { "7d": 7, "14d": 14, "30d": 30 }[input.window];
      const series = await macroHistory(ctx.history, ctx.snapshot, windowDays);
      const sample = series.some((d) => d.source === "sample");
      const { loggedDays, avgCalories, avgProtein } = loggedAverages(series);
      const today = series.find((d) => d.date === ctx.snapshot.date && d.source === "logged");
      return {
        persisted: false,
        modelResult: {
          window: input.window,
          loggedDays,
          avgCalories,
          avgProtein,
          today: today
            ? { calories: today.calories, protein: today.protein, carbs: today.carbs, fat: today.fat }
            : null,
          sample,
          note: [
            loggedDays === 0
              ? "No logged days in this window, so there is no average."
              : `Averages cover ${loggedDays} logged day${loggedDays === 1 ? "" : "s"} of ${windowDays}; days with nothing logged are left out.`,
            sample ? "Unlogged days shown are sample history, not measured intake, and are not in the averages." : null,
          ].filter(Boolean).join(" "),
        },
        artifact: {
          id: ctx.newArtifactId(),
          type: "macro_history",
          window: input.window,
          series,
          targets: ctx.snapshot.targets,
          sample,
        },
      };
    },
  }),
  defineTool({
    name: "get_inflows_outflows",
    description:
      "Compare calories consumed (inflow) against estimated calories burned (outflow: Mifflin-St Jeor BMR from the user's latest weight and height times an activity multiplier) for today or the last 7 days. Only logged days count. With no weight or height on record there is no estimate and no balance. Assumptions are listed.",
    schema: z.object({
      window: z.enum(["today", "7d"]).describe("Energy-balance window: today only, or the last 7 days."),
    }),
    run: async (input, ctx) => {
      const burn = estimateDailyBurn(ctx.snapshot);
      if (!burn) {
        return {
          persisted: false,
          modelResult: {
            window: input.window,
            estimate: null,
            note: "No weight or height on record, so there is no burn estimate and no energy balance.",
          },
        };
      }
      const { dailyBurnKcal, assumptions } = burn;
      let inflowKcal: number;
      let days: number;
      if (input.window === "today") {
        days = ctx.snapshot.meals.length > 0 ? 1 : 0;
        inflowKcal = ctx.snapshot.totals.calories;
      } else {
        const series = await macroHistory(ctx.history, ctx.snapshot, 7);
        days = series.length;
        inflowKcal = series.reduce((sum, d) => sum + d.calories, 0);
        const loggedDays = series.filter((d) => d.source === "logged").length;
        assumptions.push(
          series.length > loggedDays
            ? `Sample history: ${series.length - loggedDays} of 7 days are sample days, not measured intake.`
            : `${loggedDays} of 7 days logged; burn is counted for logged days only.`
        );
      }
      if (days === 0) {
        return {
          persisted: false,
          modelResult: {
            window: input.window,
            dailyBurnKcal,
            note: "Nothing logged in this window, so there is no energy balance.",
            assumptions,
          },
        };
      }
      const outflowKcal = dailyBurnKcal * days;
      const net = inflowKcal - outflowKcal;
      return {
        persisted: false,
        modelResult: { window: input.window, days, inflowKcal, outflowKcal, net, assumptions },
        artifact: {
          id: ctx.newArtifactId(),
          type: "inflows_outflows",
          window: input.window,
          inflowKcal,
          outflowKcal,
          net,
          assumptions,
        },
      };
    },
  }),
  defineTool({
    name: "get_weight_trend",
    description:
      "Get the user's logged weight entries over the last 30 or 90 days with the net change. Honestly reports when fewer than 2 entries exist (no trend can be computed).",
    schema: z.object({
      window: z.enum(["30d", "90d"]).describe("Trend window: weight entries from the last 30 or 90 days."),
    }),
    run: (input, ctx) => {
      const windowDays = input.window === "30d" ? 30 : 90;
      // snapshot.date is the user's calendar day, so step it in UTC: local-time
      // parsing would shift the cutoff by the server's zone offset.
      const cutoff = new Date(`${ctx.snapshot.date}T00:00:00Z`);
      cutoff.setUTCDate(cutoff.getUTCDate() - windowDays);
      const cutoffIso = cutoff.toISOString().slice(0, 10);

      const series = ctx.snapshot.bodyLog
        .filter((e): e is BodyLogEntry & { weightKg: number } => e.weightKg !== undefined)
        .filter((e) => e.date >= cutoffIso)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((e) => ({ date: e.date, weightKg: e.weightKg }));

      const insufficient = series.length < 2;
      const delta = insufficient
        ? null
        : Math.round((series[series.length - 1].weightKg - series[0].weightKg) * 10) / 10;

      return {
        persisted: false,
        modelResult: insufficient
          ? {
              insufficient: true,
              entries: series.length,
              note: "Not enough weight entries to compute a trend; need at least 2 in the window.",
            }
          : { entries: series.length, deltaKg: delta, latestKg: series[series.length - 1].weightKg },
        artifact: {
          id: ctx.newArtifactId(),
          type: "weight_trend",
          series,
          delta,
          insufficient,
        },
      };
    },
  }),
  defineTool({
    name: "log_weight",
    description:
      "Log the user's body weight for today. Prefer lb for user-facing language; kg is accepted only for conversion/storage. Use when the user states their current weight.",
    schema: z.object({
      weight: z.number().min(20).max(700).describe("Body weight value in the given unit."),
      unit: z.enum(["kg", "lb"]).describe("Unit of the weight value: kg or lb."),
    }),
    run: (input, ctx) => {
      const weightKg = Math.round((input.unit === "lb" ? input.weight * LB_TO_KG : input.weight) * 10) / 10;
      const mutation = { kind: "add_body_log" as const, entry: { date: ctx.snapshot.date, weightKg } };
      ctx.applyMutation(mutation);
      return {
        persisted: true,
        mutations: [mutation],
        modelResult: { logged: true, weightKg },
        artifact: {
          id: ctx.newArtifactId(),
          type: "body_log_confirm",
          kind: "weight",
          ...(ctx.snapshot.preferences.units === "metric"
            ? { value: weightKg, unit: "kg" }
            : { value: input.unit === "lb" ? input.weight : Math.round(weightKg * 2.20462 * 10) / 10, unit: "lb" }),
          displayValue: `${input.weight} ${input.unit}`,
        },
      };
    },
  }),
  defineTool({
    name: "log_mood",
    description:
      "Log the user's mood for today on a 1-5 scale (1 = very low, 5 = great). Use when the user reports how they're feeling.",
    schema: z.object({
      score: z.number().int().min(1).max(5).describe("Mood score from 1 (very low) to 5 (great)."),
    }),
    run: (input, ctx) => {
      const mutation = { kind: "add_body_log" as const, entry: { date: ctx.snapshot.date, mood: input.score } };
      ctx.applyMutation(mutation);
      return {
        persisted: true,
        mutations: [mutation],
        modelResult: { logged: true, mood: input.score },
        artifact: {
          id: ctx.newArtifactId(),
          type: "body_log_confirm",
          kind: "mood",
          value: input.score,
        },
      };
    },
  }),
  defineTool({
    name: "log_water",
    description:
      "Log water intake for today in milliliters. Use when the user mentions drinking water (convert cups/oz to ml first: 1 cup = 240 ml, 1 oz = 30 ml).",
    schema: z.object({
      amount_ml: z.number().min(1).max(10000).describe("Water amount in milliliters (1-10000)."),
    }),
    run: (input, ctx) => {
      const mutation = {
        kind: "add_body_log" as const,
        entry: { date: ctx.snapshot.date, waterMl: input.amount_ml },
      };
      ctx.applyMutation(mutation);
      return {
        persisted: true,
        mutations: [mutation],
        modelResult: { logged: true, waterMl: input.amount_ml },
        artifact: {
          id: ctx.newArtifactId(),
          type: "body_log_confirm",
          kind: "water",
          value: input.amount_ml,
        },
      };
    },
  }),
]);
