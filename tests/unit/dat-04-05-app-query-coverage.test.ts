import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// tests/database/app-queries.sql executes each query against the migrated schema.
// This keeps it complete: a table or RPC named under src/ must appear there.
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function referencedNames() {
  const tables = new Set<string>();
  const rpcs = new Set<string>();
  for (const file of sourceFiles(resolve("src"))) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/(?<!storage)\.from\(\s*["'`]([a-z_0-9]+)["'`]\s*\)/g)) tables.add(match[1]);
    for (const match of text.matchAll(/childRows\(\s*\w+,\s*["']([a-z_0-9]+)["']/g)) tables.add(match[1]);
    for (const match of text.matchAll(/\.rpc\(\s*["'`]([a-z_0-9]+)["'`]/g)) rpcs.add(match[1]);
    for (const match of text.matchAll(/(?:REQUIRED|SERVER)_TABLES = \[([^\]]*)\]/g)) {
      for (const name of match[1].matchAll(/"([a-z_0-9]+)"/g)) tables.add(name[1]);
    }
  }
  return { tables: [...tables].sort(), rpcs: [...rpcs].sort() };
}

describe("application query coverage in the database fixture", () => {
  const fixture = readFileSync(resolve("tests/database/app-queries.sql"), "utf8");
  const covered = new Set(
    [...fixture.matchAll(/^\s*\('([a-z_0-9:]+)','(?:authenticated|anon|service_role)'/gm)].map((match) => match[1]),
  );
  const { tables, rpcs } = referencedNames();

  it("finds the application's tables and RPCs", () => {
    expect(tables.length).toBeGreaterThan(30);
    expect(rpcs.length).toBeGreaterThan(10);
  });

  it("executes a query against every table the application uses", () => {
    expect(tables.filter((table) => !covered.has(table))).toEqual([]);
  });

  it("calls every RPC the application uses", () => {
    expect(rpcs.filter((rpc) => !covered.has(`rpc:${rpc}`))).toEqual([]);
  });
});
