import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { expect, it } from "vitest";

// Current guides: the README "Current documentation" table, the files the link
// test covers, and the dated references the README does not index but that
// describe the product as it is now (account lifecycle, signup, dependency
// review, theme ownership, the 2026-12-03 plan and handoff).
const MAINTAINED = new Set([
  "README.md", "AGENTS.md", "CLAUDE.md",
  "docs/ENVIRONMENT.md", "docs/RELEASE-RUNBOOK.md", "docs/WEB-VERIFICATION.md", "docs/SUPABASE-MIGRATION-MANIFEST.md",
  "docs/ACCOUNT-DATA-LIFECYCLE.md", "docs/FOUNDERS-SIGNUP.md", "docs/DEPENDENCY-REVIEW.md", "docs/THEME-OWNERSHIP.md",
  "docs/DEVELOPMENT-PLAN-2026-12-03.md", "docs/HANDOFF-CLAUDE-CODE.md",
  // Canonical design system; ios/scripts/generate-theme.sh and the brand release test read it.
  "docs/ios-guide/DESIGN.md",
]);
// tools/release/generate-app-store-readiness.mjs rewrites this file, so a banner would not survive.
const GENERATED = new Set(["docs/APP-STORE-READINESS.md"]);

// Records of the current acceptance run, not documents a reader could mistake
// for older instructions.
const CURRENT_RUN_RECORDS = new Set(["docs/trello-acceptance", "docs/handoff-20261203"]);

function docsMarkdown(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return CURRENT_RUN_RECORDS.has(path) ? [] : docsMarkdown(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

const topLevel = readdirSync(".").filter((name) => name.endsWith(".md"));
const docs = docsMarkdown("docs");
const documents = [...topLevel, ...docs];
const banner = (file: string) => readFileSync(file, "utf8").split("\n").slice(0, 5).filter((line) => line.startsWith("> Historical"));

it("lists only files that exist as maintained or generated", () => {
  for (const file of [...MAINTAINED, ...GENERATED]) expect(existsSync(file), file).toBe(true);
});

it("labels every docs/*.md and top-level report that is not a maintained guide as historical", () => {
  const unlabeled = documents.filter((file) => !MAINTAINED.has(file) && !GENERATED.has(file) && banner(file).length === 0);
  expect(unlabeled).toEqual([]);
});

it("gives every historical document under docs/, in any sub-folder, the standard dated banner", () => {
  expect(docs.length).toBeGreaterThan(0);
  const nonstandard = docs.filter(
    (file) => !MAINTAINED.has(file) && !GENERATED.has(file) && !banner(file).some((line) => /^> Historical document, dated \d{4}-\d{2}-\d{2}\./.test(line)),
  );
  expect(nonstandard).toEqual([]);
});

it("points each new banner at the README, and at the migration manifest where the document discusses migrations", () => {
  for (const file of documents) {
    const [line] = banner(file);
    if (!line?.startsWith("> Historical document, dated ")) continue;
    const text = readFileSync(file, "utf8").split("\n").filter((row) => !row.startsWith("> ")).join("\n");
    const head = readFileSync(file, "utf8").split("\n").slice(0, 5).join("\n");
    expect(head, file).toMatch(/Not current instructions/);
    expect(head, file).toContain("README.md");
    if (/migrat/i.test(text)) expect(head, file).toContain("SUPABASE-MIGRATION-MANIFEST.md");
    for (const link of head.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
      expect(existsSync(resolve(dirname(file), link[1])), `${file} → ${link[1]}`).toBe(true);
    }
  }
});
