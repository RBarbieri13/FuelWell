import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { goalLimits } from "@/lib/goal-target-policy";

type Migration = { name: string; sql: string };

const directory = join(process.cwd(), "supabase/migrations");
const migrations: Migration[] = readdirSync(directory).filter(name => name.endsWith(".sql")).sort()
  .map(name => ({ name, sql: readFileSync(join(directory, name), "utf8") }));
const POLICY_FILE = "20261120000100_goal_target_policy.sql";

// Each pattern captures the literal bounds of one CHECK term. The ceiling term
// starts at another column, so only its literal upper bound is compared.
const terms: Array<[string, keyof typeof goalLimits, RegExp]> = [
  ["profiles_target_limits", "calories", /\bcalorie_target BETWEEN (\d+) AND (\d+)/g],
  ["profiles_target_limits", "protein", /\bprotein_target BETWEEN (\d+) AND (\d+)/g],
  ["profiles_target_limits", "carbs", /\bcarbs_target BETWEEN (\d+) AND (\d+)/g],
  ["profiles_target_limits", "fat", /\bfat_target BETWEEN (\d+) AND (\d+)/g],
  ["goal_plans_target_limits", "floor", /\bcalorie_floor BETWEEN (\d+) AND (\d+)/g],
  ["goal_plans_target_limits", "protein", /'protein'\)::numeric BETWEEN (\d+) AND (\d+)/g],
  ["goal_plans_target_limits", "carbs", /'carbs'\)::numeric BETWEEN (\d+) AND (\d+)/g],
  ["goal_plans_target_limits", "fat", /'fat'\)::numeric BETWEEN (\d+) AND (\d+)/g],
];
const ceiling = /\bcalorie_ceiling BETWEEN calorie_floor AND (\d+)/g;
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

function mismatches(files: Migration[]) {
  const effective = effectiveConstraints(files);
  const problems: string[] = [];
  for (const name of constraintNames) {
    if (!effective.get(name)) problems.push(`${name}: no CHECK constraint in effect after all migrations`);
  }
  for (const [name, limit, pattern] of terms) {
    const body = effective.get(name);
    if (!body) continue;
    const found = [...body.matchAll(pattern)];
    if (found.length !== 1) problems.push(`${limit}: expected one CHECK term for ${pattern}, found ${found.length}`);
    for (const [, min, max] of found) {
      if (Number(min) !== goalLimits[limit][0] || Number(max) !== goalLimits[limit][1]) {
        problems.push(`${limit}: migration has ${min}..${max}, policy has ${goalLimits[limit].join("..")}`);
      }
    }
  }
  const goalBody = effective.get("goal_plans_target_limits");
  if (goalBody) {
    const ceilings = [...goalBody.matchAll(ceiling)];
    if (ceilings.length !== 1) problems.push(`calorie_ceiling: expected one CHECK term, found ${ceilings.length}`);
    for (const [, max] of ceilings) {
      if (Number(max) !== goalLimits.calories[1]) problems.push(`calorie_ceiling: migration has ${max}, policy has ${goalLimits.calories[1]}`);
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
