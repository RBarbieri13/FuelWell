import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const section = readFileSync("docs/ENVIRONMENT.md", "utf8").split("## Environments and migration targets")[1] ?? "";
const rows = section.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("| ---"));

it("maps each environment to a database target, a migration ledger source and an apply owner", () => {
  expect(rows[0]).toMatch(/Environment.*target.*ledger.*applies/i);
  for (const environment of ["Local fixture database", "Preview", "Staging", "Production"]) {
    const row = rows.find((line) => line.startsWith(`| ${environment} |`));
    expect(row, environment).toBeDefined();
    expect(row!.split("|").filter((cell) => cell.trim()), environment).toHaveLength(4);
  }
});

it("names the canonical ledger and says so where a target is undecided", () => {
  expect(section).toContain("supabase_migrations.schema_migrations");
  expect(section).toContain("SUPABASE-MIGRATION-MANIFEST.md");
  expect(section).toContain("not designated, owner decision");
});

it("states no migration count in the maintained docs that differs from the manifest", () => {
  const { migrationCount } = JSON.parse(readFileSync("tools/supabase/data/migration-manifest.json", "utf8"));
  expect(migrationCount).toBeGreaterThan(0);
  const stated = ["docs/ENVIRONMENT.md", "docs/HANDOFF-CLAUDE-CODE.md"].flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      // Paragraphs labelled REPORTED EARLIER quote a dated past result, not the current count.
      .filter((line) => !line.startsWith("**REPORTED EARLIER"))
      .flatMap((line) => [...line.matchAll(/\b(\d+)\s+(?:[A-Za-z-]+\s+){0,2}migrations?\b/gi)])
      .filter((m) => Number(m[1]) !== migrationCount)
      .map((m) => `${file}: ${m[0]}`),
  );
  expect(stated).toEqual([]);
});

it("dates and sources any hosted project status in the environment table", () => {
  const stale = rows.filter((row) => /\binactive\b/i.test(row) && !(/\d{4}-\d{2}-\d{2}/.test(row) && /\]\([^)]+\.md\)/.test(row)));
  expect(stale).toEqual([]);
});
