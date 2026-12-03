import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { goalLimits, goalPlanSchema } from "@/lib/goal-target-policy";

type Migration = { name: string; sql: string };

const directory = join(process.cwd(), "supabase/migrations");
const migrations: Migration[] = readdirSync(directory).filter(name => name.endsWith(".sql")).sort()
  .map(name => ({ name, sql: readFileSync(join(directory, name), "utf8") }));
const POLICY_FILE = "20261120000100_goal_target_policy.sql";

type Limits = Record<string, readonly [number, number]>;
const N = String.raw`(\d+(?:\.\d+)?)`;
const between = (column: string) => new RegExp(String.raw`${column} BETWEEN ${N} AND ${N}`, "g");

// Each pattern captures the literal bounds of one CHECK term. The ceiling term
// starts at another column, so only its literal upper bound is compared.
const terms: Array<[string, string, RegExp]> = [
  ["profiles_target_limits", "calories", between(String.raw`\bcalorie_target`)],
  ["profiles_target_limits", "protein", between(String.raw`\bprotein_target`)],
  ["profiles_target_limits", "carbs", between(String.raw`\bcarbs_target`)],
  ["profiles_target_limits", "fat", between(String.raw`\bfat_target`)],
  ["goal_plans_target_limits", "floor", between(String.raw`\bcalorie_floor`)],
  ["goal_plans_target_limits", "protein", between(String.raw`'protein'\)::numeric`)],
  ["goal_plans_target_limits", "carbs", between(String.raw`'carbs'\)::numeric`)],
  ["goal_plans_target_limits", "fat", between(String.raw`'fat'\)::numeric`)],
];
const ceiling = new RegExp(String.raw`\bcalorie_ceiling BETWEEN calorie_floor AND ${N}`, "g");

// goalLimits keys with no CHECK term, each with the reason. Every key must be
// in terms or here, so a new key cannot pass unnoticed. Empty: all are mapped.
const unmappedLimits: Record<string, string> = {};

// Weight and rate bounds are inline in the zod schemas, not in goalLimits, so
// each schema is probed at the database bounds and just past them.
const validPlan = {
  id: "goal-a", primaryGoal: "lose", goalReason: "", proteinStrategy: "standard", trainingPriority: "general",
  calorieFloor: 1200, calorieCeiling: 7000, macroTargets: { calories: 2000, protein: 150, carbs: 200, fat: 70 },
  adaptationPolicy: "conservative", status: "active", updatedAt: "2026-12-03T12:00:00.000Z",
};
const goalToolSchema = getTool("update_goal_plan")!.schema as ZodType;
const fieldBounds: Array<[string, RegExp, Array<[string, (value: number) => boolean]>]> = [
  ["target_weight_kg", between(String.raw`\btarget_weight_kg`), [
    ["goalPlanSchema.targetWeightKg", value => goalPlanSchema.safeParse({ ...validPlan, targetWeightKg: value }).success],
    ["update_goal_plan.target_weight_kg", value => goalToolSchema.safeParse({ target_weight_kg: value }).success],
  ]],
  ["weekly_rate_kg", between(String.raw`\bweekly_rate_kg`), [
    ["goalPlanSchema.weeklyRateKg", value => goalPlanSchema.safeParse({ ...validPlan, weeklyRateKg: value }).success],
    ["update_goal_plan.weekly_rate_kg", value => goalToolSchema.safeParse({ weekly_rate_kg: value }).success],
  ]],
];
const STEP = 0.01;
const constraintNames = ["profiles_target_limits", "goal_plans_target_limits"];

function checkBody(sql: string, open: number) {
  let depth = 0;
  for (let index = open; index < sql.length; index += 1) {
    if (sql[index] === "(") depth += 1;
    if (sql[index] === ")" && --depth === 0) return sql.slice(open + 1, index);
  }
  throw new Error("Unbalanced CHECK constraint");
}

// Applies every migration in order, so a later definition of a constraint
// replaces an earlier one and a later DROP removes it.
function effectiveConstraints(files: Migration[]) {
  const effective = new Map<string, string | null>();
  for (const file of files) {
    const sql = file.sql.replace(/--[^\n]*/g, "");
    const events: Array<{ at: number; name: string; body: string | null }> = [];
    for (const match of sql.matchAll(/\bDROP\s+CONSTRAINT\s+(?:IF\s+EXISTS\s+)?"?(\w+)"?/gi)) {
      events.push({ at: match.index, name: match[1], body: null });
    }
    for (const match of sql.matchAll(/\bCONSTRAINT\s+"?(\w+)"?\s+CHECK\s*\(/gi)) {
      events.push({ at: match.index, name: match[1], body: checkBody(sql, match.index + match[0].length - 1) });
    }
    for (const event of events.sort((a, b) => a.at - b.at)) {
      if (constraintNames.includes(event.name)) effective.set(event.name, event.body);
    }
  }
  return effective;
}

function mismatches(files: Migration[], limits: Limits = goalLimits, allowed: Record<string, string> = unmappedLimits) {
  const effective = effectiveConstraints(files);
  const problems: string[] = [];
  const mapped = new Set(terms.map(([, limit]) => limit));
  for (const key of Object.keys(limits)) {
    if (!mapped.has(key) && !(key in allowed)) problems.push(`${key}: goalLimits key has no CHECK term and no allow-list entry`);
  }
  for (const key of Object.keys(allowed)) {
    if (!(key in limits)) problems.push(`${key}: allow-list entry is not a goalLimits key`);
    else if (mapped.has(key)) problems.push(`${key}: allow-listed but has a CHECK term`);
  }
  for (const name of constraintNames) {
    if (!effective.get(name)) problems.push(`${name}: no CHECK constraint in effect after all migrations`);
  }
  for (const [name, limit, pattern] of terms) {
    const body = effective.get(name);
    if (!body) continue;
    const found = [...body.matchAll(pattern)];
    if (found.length !== 1) problems.push(`${limit}: expected one CHECK term for ${pattern}, found ${found.length}`);
    if (!limits[limit]) continue;
    for (const [, min, max] of found) {
      if (Number(min) !== limits[limit][0] || Number(max) !== limits[limit][1]) {
        problems.push(`${limit}: migration has ${min}..${max}, policy has ${limits[limit].join("..")}`);
      }
    }
  }
  const goalBody = effective.get("goal_plans_target_limits");
  if (goalBody) {
    const ceilings = [...goalBody.matchAll(ceiling)];
    if (ceilings.length !== 1) problems.push(`calorie_ceiling: expected one CHECK term, found ${ceilings.length}`);
    for (const [, max] of ceilings) {
      if (Number(max) !== limits.calories?.[1]) problems.push(`calorie_ceiling: migration has ${max}, policy has ${limits.calories?.[1]}`);
    }
    for (const [column, pattern, schemas] of fieldBounds) {
      const found = [...goalBody.matchAll(pattern)];
      if (found.length !== 1) problems.push(`${column}: expected one CHECK term, found ${found.length}`);
      for (const [, min, max] of found) {
        const [low, high] = [Number(min), Number(max)];
        for (const [label, accepts] of schemas) {
          if (!accepts(low) || !accepts(high) || accepts(low - STEP) || accepts(high + STEP)) {
            problems.push(`${label}: does not accept exactly the migration range ${min}..${max}`);
          }
        }
      }
    }
  }
  return problems;
}

const policySql = migrations.find(file => file.name === POLICY_FILE)!.sql;
const editPolicy = (from: string, to: string) =>
  migrations.map(file => file.name === POLICY_FILE ? { ...file, sql: file.sql.replace(from, to) } : file);
const later = (sql: string) => [...migrations, { name: "29991231000000_later.sql", sql }];
const goalCheck = policySql.slice(policySql.indexOf("ALTER TABLE public.goal_plans"), policySql.indexOf("ALTER TABLE public.meal_items"));

describe("goal limits in the policy and in the migration CHECK constraints", () => {
  it("are the same numbers", () => {
    expect(mismatches(migrations)).toEqual([]);
  });

  it("reports a bound that drifts in either place", () => {
    expect(mismatches(editPolicy("protein_target BETWEEN 40 AND 400", "protein_target BETWEEN 40 AND 450")))
      .toEqual(["protein: migration has 40..450, policy has 40..400"]);
    expect(mismatches(editPolicy("(macro_targets->>'fat')::numeric BETWEEN 20 AND 250", "(macro_targets->>'fat')::numeric BETWEEN 25 AND 250")))
      .toEqual(["fat: migration has 25..250, policy has 20..250"]);
    expect(mismatches(editPolicy("calorie_ceiling BETWEEN calorie_floor AND 7000", "calorie_ceiling BETWEEN calorie_floor AND 7500")))
      .toEqual(["calorie_ceiling: migration has 7500, policy has 7000"]);
    expect(mismatches(editPolicy("fat_target BETWEEN 20 AND 250", "fat_target > 20"))[0]).toContain("expected one CHECK term");
  });

  it("reports weight and rate bounds that differ from either zod schema", () => {
    expect(mismatches(editPolicy("target_weight_kg BETWEEN 35 AND 300", "target_weight_kg BETWEEN 30 AND 300"))).toEqual([
      "goalPlanSchema.targetWeightKg: does not accept exactly the migration range 30..300",
      "update_goal_plan.target_weight_kg: does not accept exactly the migration range 30..300",
    ]);
    expect(mismatches(editPolicy("weekly_rate_kg BETWEEN 0 AND 1.5", "weekly_rate_kg BETWEEN 0 AND 1.25"))).toEqual([
      "goalPlanSchema.weeklyRateKg: does not accept exactly the migration range 0..1.25",
      "update_goal_plan.weekly_rate_kg: does not accept exactly the migration range 0..1.25",
    ]);
    expect(mismatches(editPolicy("weekly_rate_kg IS NULL OR weekly_rate_kg BETWEEN 0 AND 1.5", "weekly_rate_kg IS NULL")))
      .toEqual(["weekly_rate_kg: expected one CHECK term, found 0"]);
  });

  it("fails on a goalLimits key with no CHECK term unless it is allow-listed with a reason", () => {
    const withNew = { ...goalLimits, sodium: [0, 5000] as const };
    expect(mismatches(migrations, withNew)).toEqual(["sodium: goalLimits key has no CHECK term and no allow-list entry"]);
    expect(mismatches(migrations, withNew, { sodium: "app-only display cap" })).toEqual([]);
    expect(mismatches(migrations, goalLimits, { sodium: "stale" })).toEqual(["sodium: allow-list entry is not a goalLimits key"]);
    expect(mismatches(migrations, goalLimits, { fat: "wrong" })).toEqual(["fat: allow-listed but has a CHECK term"]);
  });

  it("uses the latest definition when a later migration replaces a constraint", () => {
    const replaced = goalCheck.replace("ADD CONSTRAINT", "DROP CONSTRAINT goal_plans_target_limits,\n  ADD CONSTRAINT")
      .replace("'protein')::numeric BETWEEN 40 AND 400", "'protein')::numeric BETWEEN 40 AND 450");
    expect(mismatches(later(replaced))).toEqual(["protein: migration has 40..450, policy has 40..400"]);
    expect(mismatches(later(`${replaced}\n${goalCheck.replace("ADD CONSTRAINT", "DROP CONSTRAINT IF EXISTS goal_plans_target_limits,\n  ADD CONSTRAINT")}`)))
      .toEqual([]);
  });

  it("fails when a later migration drops a constraint without replacing it", () => {
    expect(mismatches(later("ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_target_limits;")))
      .toEqual(["profiles_target_limits: no CHECK constraint in effect after all migrations"]);
  });

  it("ignores commented-out SQL", () => {
    expect(mismatches(later("-- ALTER TABLE public.profiles DROP CONSTRAINT profiles_target_limits;"))).toEqual([]);
  });
});
