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
