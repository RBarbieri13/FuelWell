import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { goalLimits } from "@/lib/goal-target-policy";

const migration = readFileSync(join(process.cwd(), "supabase/migrations/20261120000100_goal_target_policy.sql"), "utf8");

// Each pattern captures the literal bounds of one CHECK term. The ceiling term
// starts at another column, so only its literal upper bound is compared.
const terms: Array<[keyof typeof goalLimits, RegExp]> = [
  ["calories", /\bcalorie_target BETWEEN (\d+) AND (\d+)/g],
  ["protein", /\bprotein_target BETWEEN (\d+) AND (\d+)/g],
  ["carbs", /\bcarbs_target BETWEEN (\d+) AND (\d+)/g],
  ["fat", /\bfat_target BETWEEN (\d+) AND (\d+)/g],
  ["floor", /\bcalorie_floor BETWEEN (\d+) AND (\d+)/g],
  ["protein", /'protein'\)::numeric BETWEEN (\d+) AND (\d+)/g],
  ["carbs", /'carbs'\)::numeric BETWEEN (\d+) AND (\d+)/g],
  ["fat", /'fat'\)::numeric BETWEEN (\d+) AND (\d+)/g],
];
const ceiling = /\bcalorie_ceiling BETWEEN calorie_floor AND (\d+)/g;

function mismatches(sql: string) {
  const problems: string[] = [];
  for (const [limit, pattern] of terms) {
    const found = [...sql.matchAll(pattern)];
    if (found.length !== 1) problems.push(`${limit}: expected one CHECK term for ${pattern}, found ${found.length}`);
    for (const [, min, max] of found) {
      if (Number(min) !== goalLimits[limit][0] || Number(max) !== goalLimits[limit][1]) {
        problems.push(`${limit}: migration has ${min}..${max}, policy has ${goalLimits[limit].join("..")}`);
      }
    }
  }
  const ceilings = [...sql.matchAll(ceiling)];
  if (ceilings.length !== 1) problems.push(`calorie_ceiling: expected one CHECK term, found ${ceilings.length}`);
  for (const [, max] of ceilings) {
    if (Number(max) !== goalLimits.calories[1]) problems.push(`calorie_ceiling: migration has ${max}, policy has ${goalLimits.calories[1]}`);
  }
  return problems;
}

describe("goal limits in the policy and in the migration CHECK constraints", () => {
  it("are the same numbers", () => {
    expect(mismatches(migration)).toEqual([]);
  });

  it("reports a bound that drifts in either place", () => {
    expect(mismatches(migration.replace("protein_target BETWEEN 40 AND 400", "protein_target BETWEEN 40 AND 450")))
      .toEqual(["protein: migration has 40..450, policy has 40..400"]);
    expect(mismatches(migration.replace("(macro_targets->>'fat')::numeric BETWEEN 20 AND 250", "(macro_targets->>'fat')::numeric BETWEEN 25 AND 250")))
      .toEqual(["fat: migration has 25..250, policy has 20..250"]);
    expect(mismatches(migration.replace("calorie_ceiling BETWEEN calorie_floor AND 7000", "calorie_ceiling BETWEEN calorie_floor AND 7500")))
      .toEqual(["calorie_ceiling: migration has 7500, policy has 7000"]);
    expect(mismatches(migration.replace("fat_target BETWEEN 20 AND 250", "fat_target > 20"))[0]).toContain("expected one CHECK term");
  });
});
