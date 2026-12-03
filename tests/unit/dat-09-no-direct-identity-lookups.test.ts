import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const LOOKUP = /\bauth\s*\??\.\s*(?:getUser|getSession)\s*\(/;
const EVERY_LOOKUP = new RegExp(LOOKUP.source, "g");

// API routes that still look identity up themselves, each with the reason it
// has not moved to readApiIdentity. Remove an entry when its route moves.
const ALLOWED_ROUTES: Record<string, string> = {
  "src/app/api/user-state/goal-context/route.ts":
    "Was being changed by other work when this check landed. It still answers a lookup error as signed out and must move to readApiIdentity.",
  "src/app/api/launch-preflight/route.ts":
    "Verifies a release operator's bearer token with getUser(token), not the cookie session. A lookup error answers 403 and nothing falls back to preview or sample data.",
};

function sourceFiles(directory: string): string[] {
  return readdirSync(path.join(ROOT, directory), { withFileTypes: true }).flatMap((entry) => {
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(relative);
    return /\.tsx?$/.test(entry.name) ? [relative] : [];
  });
}

function lookupLines(file: string): number[] {
  const source = readFileSync(path.join(ROOT, file), "utf8");
  return [...source.matchAll(EVERY_LOOKUP)].map((match) => source.slice(0, match.index).split("\n").length);
}

describe("identity lookups in API routes", () => {
  const routes = sourceFiles("src/app/api").filter((file) => /\/route\.tsx?$/.test(file));
  const routeSet = new Set(routes);

  it("finds the API routes", () => {
    expect(routes).toContain("src/app/api/coach/history/route.ts");
    expect(routes.length).toBeGreaterThanOrEqual(10);
  });

  it("recognises a direct lookup however it is spaced", () => {
    for (const call of ["supabase.auth.getUser()", "await client.auth.getUser(token)", "auth.getSession()", "supabase.auth\n    .getUser()", "client?.auth?.getUser()"]) {
      expect(LOOKUP.test(call), call).toBe(true);
    }
    for (const call of ["readApiIdentity()", "lookUpIdentity(supabase)", "supabase.auth.getClaims()", "auth.signOut()"]) {
      expect(LOOKUP.test(call), call).toBe(false);
    }
  });

  it("go through the shared helper, apart from the named exceptions", () => {
    const direct = routes.filter((file) => LOOKUP.test(readFileSync(path.join(ROOT, file), "utf8")));
    expect(direct.filter((file) => !(file in ALLOWED_ROUTES))).toEqual([]);
    for (const reason of Object.values(ALLOWED_ROUTES)) expect(reason.length).toBeGreaterThan(20);
  });

  // Not a gate: pages, client components, hooks and server actions resolve
  // identity under other rules. The list is printed so a report can name them.
  it("lists every other direct lookup under src without failing", () => {
    const others = sourceFiles("src")
      .filter((file) => !routeSet.has(file) && file !== "src/lib/api-identity.ts")
      .flatMap((file) => {
        const lines = lookupLines(file);
        if (lines.length === 0) return [];
        const client = /^\s*["']use client["']/.test(readFileSync(path.join(ROOT, file), "utf8"));
        return [`${client ? "client" : "server"} ${file}:${lines.join(",")}`];
      });
    console.info(`Direct identity lookups outside API route files (${others.length}):\n${others.join("\n")}`);
    expect(Array.isArray(others)).toBe(true);
  });
});
