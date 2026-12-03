import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

const runbook = readFileSync("docs/RELEASE-RUNBOOK.md", "utf8");
const section = runbook.split(/^## /m).find((part) => part.startsWith("Dated release register")) ?? "";
const rows = section
  .split("\n")
  .filter((line) => line.startsWith("|") && !/^\|\s*(Observed|-+)/.test(line));

const mailboxUrl = /https?:\/\/(mail\.google\.com|outlook\.(office|office365|live)\.com)/i;
const textExtensions = new Set([".md", ".json", ".txt", ".csv", ".html", ".sql", ".ts", ".swift", ".yml"]);

// A linked directory counts as linking every text file beneath it.
function filesUnder(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).flatMap((name) => filesUnder(join(path, name)));
}

const linkedRepositoryFiles = [...section.matchAll(/\]\(([^)\s]+)\)/g)]
  .map((match) => match[1].split("#")[0])
  .filter((target) => target && !/^[a-z]+:/i.test(target))
  .map((target) => normalize(join(dirname("docs/RELEASE-RUNBOOK.md"), target)))
  .flatMap(filesUnder)
  .filter((path) => textExtensions.has(extname(path)));

describe("DOC-01 dated release register", () => {
  it("has rows", () => {
    expect(rows.length).toBeGreaterThan(0);
  });

  it("starts every row with an ISO date", () => {
    for (const row of rows) {
      expect(row.split("|")[1].trim(), row.slice(0, 80)).toMatch(/^\d{4}-\d{2}-\d{2}\b/);
    }
  });

  it("has a 2026-12-03 row that points to docs/trello-acceptance", () => {
    expect(rows.some((row) => /^\|\s*2026-12-03/.test(row) && row.includes("trello-acceptance/"))).toBe(true);
  });

  it("links no private mailbox", () => {
    expect(section).not.toMatch(/mail\.google\.com|outlook\.(office|live)\.com/i);
  });

  it("links no repository file that carries a private mailbox URL", () => {
    expect(linkedRepositoryFiles).toContain("docs/ALPHA-STABILIZATION.md");
    const hits = linkedRepositoryFiles.flatMap((path) =>
      readFileSync(path, "utf8")
        .split("\n")
        .flatMap((line, index) => (mailboxUrl.test(line) ? [`${path}:${index + 1}`] : [])),
    );
    expect(hits).toEqual([]);
  });
});
