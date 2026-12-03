import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The database repeats the goal energy rule that src/lib/goal-target-policy.ts applies to
// a goal plan. This reads the numbers back out of the migration so the two cannot drift
// unnoticed. tests/database/goal-energy-rule.sql proves the behaviour.
const migration = readFileSync(resolve("supabase/migrations/20261203100100_goal_macro_energy_rule.sql"), "utf8");
// The comments restate the rule in prose and in the audit queries; only executed SQL counts.
const executed = migration.split("\n").filter((line) => !line.trimStart().startsWith("--")).join("\n");
const checks = [...executed.matchAll(/ADD CONSTRAINT (\w+) CHECK \(([\s\S]*?)\) NOT VALID;/g)].map((match) => ({
  name: match[1],
  body: match[2],
}));
const factors = (body: string, operand: RegExp) =>
  [...body.matchAll(new RegExp(`${operand.source}::numeric \\* (\\d+(?:\\.\\d+)?)`, "g"))].map((match) => Number(match[1]));

describe("goal energy rule in the database matches the app rule", () => {
  it("adds one unvalidated check on each table that stores goal targets", () => {
    expect(checks.map((check) => check.name)).toEqual(["goal_plans_target_macro_energy", "profiles_target_macro_energy"]);
  });

  it("uses the app's tolerance", () => {
    for (const { body } of checks) {
      const tolerance = [...body.matchAll(/<=\s*(\d+(?:\.\d+)?)\s*\*\s*greatest\(/g)].map((match) => Number(match[1]));
      // The orchestrator will tie this literal to GOAL_ENERGY_TOLERANCE from
      // src/lib/goal-target-policy.ts after the branches merge; the constant does not
      // exist on this branch, so it cannot be imported here.
      expect(tolerance).toEqual([0.7]);
      // No other fractional number can change the comparison.
      expect(body.match(/\d+\.\d+/g)).toEqual(["0.7"]);
    }
  });

  it("weighs protein, carbs and fat at 4, 4 and 9 kcal per gram on both sides of the comparison", () => {
    const [plans, profiles] = checks;
    expect(factors(plans.body, /\(macro_targets->>'protein'\)/)).toEqual([4, 4]);
    expect(factors(plans.body, /\(macro_targets->>'carbs'\)/)).toEqual([4, 4]);
    expect(factors(plans.body, /\(macro_targets->>'fat'\)/)).toEqual([9, 9]);
    expect(factors(profiles.body, /protein_target/)).toEqual([4, 4]);
    expect(factors(profiles.body, /carbs_target/)).toEqual([4, 4]);
    expect(factors(profiles.body, /fat_target/)).toEqual([9, 9]);
  });

  it("compares the absolute gap with the tolerance times the larger of energy and calories", () => {
    for (const { body } of checks) {
      expect(body.replace(/\s+/g, " ")).toMatch(/abs\(.+ - .*calorie.*\) <= 0\.7 \* greatest\(.+, .*calorie.*\)/);
    }
  });
});
