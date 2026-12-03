import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_TARGETS } from "@/lib/fuelwell-data";
import { GOAL_ENERGY_TOLERANCE, macroEnergy } from "@/lib/goal-target-policy";

// A profile target may be NULL, and every reader fills a NULL in with DEFAULT_TARGETS.
// The database energy rule judges a row with the same numbers filled in, so the two must
// not drift. tests/database/goal-energy-rule.sql proves the behaviour.
const column = { calorie_target: "calories", protein_target: "protein", carbs_target: "carbs", fat_target: "fat" } as const;
type Column = keyof typeof column;

const directory = join(process.cwd(), "supabase/migrations");
const migrations = readdirSync(directory).filter(name => name.endsWith(".sql")).sort()
  .map(name => readFileSync(join(directory, name), "utf8").replace(/--[^\n]*/g, ""));

// The last definition wins, so a later migration that redefines the function is the one read.
function profileRule(files: string[]) {
  const bodies = files.flatMap(sql =>
    [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.enforce_profile_macro_energy\(\)[\s\S]*?AS \$\$([\s\S]*?)\$\$;/g)].map(match => match[1]));
  return bodies.at(-1) ?? "";
}

function problems(body: string, defaults: Record<string, number> = DEFAULT_TARGETS) {
  const found: string[] = [];
  const [declarations, statements = ""] = body.split(/\bBEGIN\b/);
  for (const [name, target] of Object.entries(column)) {
    const filled = [...declarations.matchAll(new RegExp(String.raw`\b${name} numeric := coalesce\(NEW\.${name}, (\d+)\);`, "g"))];
    if (filled.length !== 1) found.push(`${name}: expected one default, found ${filled.length}`);
    for (const [, value] of filled) {
      if (Number(value) !== defaults[target]) found.push(`${name}: database fills in ${value}, the app fills in ${defaults[target]}`);
    }
  }
  // The comparison must use the filled-in values, never the row's own possibly NULL ones.
  const comparison = statements.match(/IF NOT \(([\s\S]*?)\) THEN\s+RAISE/)?.[1];
  if (!comparison) found.push("no comparison found");
  else if (/\b(NEW|OLD)\./.test(comparison)) found.push("the comparison reads a target straight from the row");
  return found;
}

const body = profileRule(migrations);

describe("NULL profile targets are judged as the app's defaults", () => {
  it("fills each NULL target with the default the app reads", () => {
    expect(body).not.toBe("");
    expect(problems(body)).toEqual([]);
  });

  it("reports a default that drifts on either side, a missing one, and a comparison that skips them", () => {
    expect(problems(body.replace("coalesce(NEW.fat_target, 65)", "coalesce(NEW.fat_target, 70)")))
      .toEqual(["fat_target: database fills in 70, the app fills in 65"]);
    expect(problems(body, { ...DEFAULT_TARGETS, calories: 2100 }))
      .toEqual(["calorie_target: database fills in 2000, the app fills in 2100"]);
    expect(problems(body.replace("coalesce(NEW.carbs_target, 250)", "NEW.carbs_target")))
      .toEqual(["carbs_target: expected one default, found 0"]);
    expect(problems(body.replace("fat_target::numeric * 9 - calorie_target", "NEW.fat_target::numeric * 9 - calorie_target")))
      .toEqual(["the comparison reads a target straight from the row"]);
  });

  it("reads the latest definition when a later migration replaces the function", () => {
    const later = `CREATE OR REPLACE FUNCTION public.enforce_profile_macro_energy() RETURNS trigger LANGUAGE plpgsql AS $$${
      body.replace("coalesce(NEW.protein_target, 150)", "coalesce(NEW.protein_target, 160)")}$$;`;
    expect(problems(profileRule([...migrations, later]))).toEqual(["protein_target: database fills in 160, the app fills in 150"]);
  });

  it("accepts a profile with no targets at all: the defaults satisfy the rule", () => {
    const energy = macroEnergy(DEFAULT_TARGETS);
    expect(Math.abs(energy - DEFAULT_TARGETS.calories) / Math.max(energy, DEFAULT_TARGETS.calories)).toBeLessThanOrEqual(GOAL_ENERGY_TOLERANCE);
  });

  // Readers that import DEFAULT_TARGETS cannot drift; this covers the ones that spell the number out.
  it("finds no reader in src that fills a NULL profile target with another literal", () => {
    const literals = readdirSync("src", { recursive: true, encoding: "utf8" }).filter(name => /\.tsx?$/.test(name))
      .flatMap(name => [...readFileSync(join("src", name), "utf8").matchAll(/\b(calorie_target|protein_target|carbs_target|fat_target) \?\? (\d+)/g)]
        .map(match => ({ file: name, column: match[1] as Column, value: Number(match[2]) })));
    expect(literals.filter(literal => literal.value !== DEFAULT_TARGETS[column[literal.column]])).toEqual([]);
  });
});
