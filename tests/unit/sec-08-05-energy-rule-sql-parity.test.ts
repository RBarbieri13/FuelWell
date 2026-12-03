import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GOAL_ENERGY_TOLERANCE, macroEnergy } from "@/lib/goal-target-policy";

// The database repeats the goal energy rule that src/lib/goal-target-policy.ts applies to
// a goal plan. This reads the numbers back out of the migration so the two cannot drift
// unnoticed. tests/database/goal-energy-rule.sql proves the behaviour.
const migration = readFileSync(resolve("supabase/migrations/20261203100100_goal_macro_energy_rule.sql"), "utf8");
// The comments restate the rule in prose and in the audit queries; only executed SQL counts.
const executed = migration.split("\n").filter((line) => !line.trimStart().startsWith("--")).join("\n");
// Each rule is the condition of one trigger function, which refuses under the rule's name.
const checks = [...executed.matchAll(/IF NOT \(([\s\S]*?)\) THEN\s+RAISE EXCEPTION [^;]*?CONSTRAINT = '(\w+)';/g)].map((match) => ({
  name: match[2],
  body: match[1],
}));
const triggers = [...executed.matchAll(/CREATE OR REPLACE TRIGGER (\w+) AFTER INSERT OR UPDATE ON public\.(\w+)\s+FOR EACH ROW/g)]
  .map((match) => `${match[1]} on ${match[2]}`);
const factors = (body: string, operand: RegExp) =>
  [...body.matchAll(new RegExp(`${operand.source}::numeric \\* (\\d+(?:\\.\\d+)?)`, "g"))].map((match) => Number(match[1]));
// The app's kcal per gram, read from the function the app rule uses.
const appFactor = {
  protein: macroEnergy({ protein: 1, carbs: 0, fat: 0 }),
  carbs: macroEnergy({ protein: 0, carbs: 1, fat: 0 }),
  fat: macroEnergy({ protein: 0, carbs: 0, fat: 1 }),
};

describe("goal energy rule in the database matches the app rule", () => {
  it("adds one rule, on inserts and updates, to each table that stores goal targets", () => {
    expect(checks.map((check) => check.name)).toEqual(["goal_plans_target_macro_energy", "profiles_target_macro_energy"]);
    expect(triggers).toEqual(["goal_plans_target_macro_energy on goal_plans", "profiles_target_macro_energy on profiles"]);
  });

  it("uses the app's tolerance", () => {
    for (const { body } of checks) {
      const tolerance = [...body.matchAll(/<=\s*(\d+(?:\.\d+)?)\s*\*\s*greatest\(/g)].map((match) => Number(match[1]));
      expect(tolerance).toEqual([0.7]);
      expect(tolerance).toEqual([GOAL_ENERGY_TOLERANCE]);
      // No other fractional number can change the comparison.
      expect(body.match(/\d+\.\d+/g)).toEqual(["0.7"]);
      expect(body.match(/\d+\.\d+/g)).toEqual([String(GOAL_ENERGY_TOLERANCE)]);
    }
  });

  it("weighs protein, carbs and fat at 4, 4 and 9 kcal per gram on both sides of the comparison", () => {
    const [plans, profiles] = checks;
    expect(factors(plans.body, /\(NEW\.macro_targets->>'protein'\)/)).toEqual([4, 4]);
    expect(factors(plans.body, /\(NEW\.macro_targets->>'carbs'\)/)).toEqual([4, 4]);
    expect(factors(plans.body, /\(NEW\.macro_targets->>'fat'\)/)).toEqual([9, 9]);
    expect(factors(profiles.body, /protein_target/)).toEqual([4, 4]);
    expect(factors(profiles.body, /carbs_target/)).toEqual([4, 4]);
    expect(factors(profiles.body, /fat_target/)).toEqual([9, 9]);
    expect(appFactor).toEqual({ protein: 4, carbs: 4, fat: 9 });
    const columns: Array<[string, Record<keyof typeof appFactor, RegExp>]> = [
      [plans.body, { protein: /\(NEW\.macro_targets->>'protein'\)/, carbs: /\(NEW\.macro_targets->>'carbs'\)/, fat: /\(NEW\.macro_targets->>'fat'\)/ }],
      [profiles.body, { protein: /protein_target/, carbs: /carbs_target/, fat: /fat_target/ }],
    ];
    for (const [body, operands] of columns) {
      for (const macro of ["protein", "carbs", "fat"] as const) {
        expect(factors(body, operands[macro])).toEqual([appFactor[macro], appFactor[macro]]);
      }
    }
  });

  it("compares the absolute gap with the tolerance times the larger of energy and calories", () => {
    for (const { body } of checks) {
      expect(body.replace(/\s+/g, " ")).toMatch(/abs\(.+ - .*calorie.*\) <= 0\.7 \* greatest\(.+, .*calorie.*\)/);
      const tolerance = String(GOAL_ENERGY_TOLERANCE).replace(".", "\\.");
      expect(body.replace(/\s+/g, " ")).toMatch(new RegExp(`abs\\(.+ - .*calorie.*\\) <= ${tolerance} \\* greatest\\(.+, .*calorie.*\\)`));
    }
  });
});
