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
