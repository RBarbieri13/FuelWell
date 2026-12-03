import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { expect, it } from "vitest";

it.each([
  "README.md", "docs/ENVIRONMENT.md", "docs/RELEASE-RUNBOOK.md", "tools/build-dashboard/README.md",
])("resolves the current local setup and release links in %s", (file) => {
  const doc = readFileSync(file, "utf8");
  for (const link of doc.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
    const path = link[1].split("#")[0];
    if (!path || /^[a-z]+:/i.test(path)) continue;
    expect(existsSync(resolve(dirname(file), path)), `${file} → ${path}`).toBe(true);
  }
});

it("documents the root application's named environment variables", () => {
  const reference = readFileSync("docs/ENVIRONMENT.md", "utf8");
  const files = readdirSync("src", { recursive: true, encoding: "utf8" });
  for (const file of files.filter(name => /\.[tj]sx?$/.test(name))) {
    const code = readFileSync(resolve("src", file), "utf8");
    for (const match of code.matchAll(/\bprocess\.env\.([A-Z][A-Z0-9_]*)/g)) {
      expect(reference, `${file} uses ${match[1]}`).toContain("`" + match[1] + "`");
    }
  }
});
