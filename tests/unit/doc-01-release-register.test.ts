import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const runbook = readFileSync("docs/RELEASE-RUNBOOK.md", "utf8");
const section = runbook.split(/^## /m).find((part) => part.startsWith("Dated release register")) ?? "";
const rows = section
  .split("\n")
  .filter((line) => line.startsWith("|") && !/^\|\s*(Observed|-+)/.test(line));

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
});
