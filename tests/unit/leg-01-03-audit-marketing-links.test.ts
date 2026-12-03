import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(resolve("tools/supabase/audit-marketing-links.sql"), "utf8");
const code = sql.split("\n").filter((line) => !line.trimStart().startsWith("--")).join("\n");

describe("marketing link audit query", () => {
  it("is one select over the linked tables and account emails", () => {
    expect(code.match(/;/g)).toHaveLength(1);
    expect(code).toMatch(/^\s*select\b/i);
    expect(code).toContain("public.marketing_signups");
    expect(code).toContain("public.founders_100");
    expect(code).toContain("auth.users");
  });

  it("contains no statement that changes data or settings", () => {
    expect(code).not.toMatch(/\b(insert|update|delete|truncate|drop|alter|create|grant|revoke|merge|copy|call|do|set|reset|vacuum|lock|comment|refresh)\b/i);
  });
});

describe("release runbook step for the marketing link audit", () => {
  const runbook = readFileSync(resolve("docs/RELEASE-RUNBOOK.md"), "utf8");
  const verification = runbook.split(/^## /m).find((part) => part.startsWith("Candidate verification")) ?? "";
  const steps = verification.split("\n").filter((line) => /^\d+\. /.test(line));
  const step = steps.find((line) => line.includes("audit-marketing-links.sql")) ?? "";

  it("is one numbered candidate verification step that links the audit file", () => {
    expect(steps.filter((line) => line.includes("audit-marketing-links.sql"))).toHaveLength(1);
    expect(step).toContain("](../tools/supabase/audit-marketing-links.sql)");
    expect(steps.map((line) => Number(line.split(".")[0]))).toEqual(steps.map((_, index) => index + 1));
  });

  it("says who runs it, where the output goes and what is recorded", () => {
    expect(step).toMatch(/once per hosted database/i);
    expect(step).toContain("`auth.users`");
    expect(step).toMatch(/private file outside the repository/);
    expect(step).toMatch(/run date and the row count, without addresses/);
  });
});
