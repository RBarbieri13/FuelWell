import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const SKIPPED_DIRS = new Set(["node_modules", ".next", "dist", "build", "test-results", "playwright-report"]);
const SCANNED_ROOTS = ["src", "scripts", "tools", "tests"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED_DIRS.has(entry.name)) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.[cm]?[tj]sx?$/.test(entry.name) ? [path] : [];
  });
}

it("documents every process.env name read by the app, scripts, tools, tests and root config", () => {
  const reference = readFileSync("docs/ENVIRONMENT.md", "utf8");
  const files = [
    ...SCANNED_ROOTS.flatMap(sourceFiles),
    ...readdirSync(".").filter((name) => /\.config\.[cm]?[tj]s$/.test(name)),
  ];
  const missing = new Map<string, string>();
  for (const file of files) {
    for (const match of readFileSync(file, "utf8").matchAll(/\bprocess\.env\.([A-Z][A-Z0-9_]*)/g)) {
      if (!reference.includes("`" + match[1] + "`")) missing.set(match[1], file);
    }
  }
  for (const workflow of readdirSync(".github/workflows").filter((name) => /\.ya?ml$/.test(name))) {
    for (const match of readFileSync(join(".github/workflows", workflow), "utf8").matchAll(/\bvars\.([A-Z][A-Z0-9_]*)/g)) {
      if (!reference.includes("`" + match[1] + "`")) missing.set(match[1], workflow);
    }
  }
  expect([...missing].map(([name, file]) => `${name} (${file})`)).toEqual([]);
});
