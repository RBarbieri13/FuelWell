import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const LOOKUP = /\bauth\s*\??\.\s*(?:getUser|getSession)\s*\(/;
const EVERY_LOOKUP = new RegExp(LOOKUP.source, "g");

// API routes that still look identity up themselves, each with the reason it
// has not moved to readApiIdentity. Remove an entry when its route moves.
const ALLOWED_ROUTES: Record<string, string> = {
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
});

// Everything under src that is not an API route file: client components,
// client stores and hooks, server actions, pages and shared modules. Remove an
// entry when its file stops calling the auth client's lookup.
const ALLOWED_ELSEWHERE: Record<string, string> = {
  "src/lib/api-identity.ts":
    "lookUpIdentity: the one server lookup. The proxy, pages, API routes and server actions all classify its result with the same rule.",
  "src/lib/client-identity.ts":
    "readClientIdentity: the one browser lookup. It keeps a failed lookup apart from a missing session for every client component and store.",
};

describe("identity lookups in client components, client stores and server actions", () => {
  const routes = new Set(sourceFiles("src/app/api").filter((file) => /\/route\.tsx?$/.test(file)));
  const files = sourceFiles("src").filter((file) => !routes.has(file));
  const directive = (file: string) =>
    /^\s*["']use (client|server)["']/.exec(readFileSync(path.join(ROOT, file), "utf8"))?.[1] ?? "none";

  it("finds client components, client stores and server actions", () => {
    expect(directive("src/components/layout/user-menu.tsx")).toBe("client");
    expect(directive("src/lib/preferences-sync.tsx")).toBe("client");
    expect(directive("src/lib/use-grocery-list.ts")).toBe("client");
    expect(directive("src/app/app/update-password/actions.ts")).toBe("server");
    expect(files).toContain("src/lib/coach/client-store.ts");
    expect(files.filter((file) => directive(file) === "client").length).toBeGreaterThanOrEqual(50);
  });

  it("go through the shared identity sources, apart from the named exceptions", () => {
    const direct = files.flatMap((file) => {
      const lines = lookupLines(file);
      if (lines.length === 0 || file in ALLOWED_ELSEWHERE) return [];
      return [`${directive(file)} ${file}:${lines.join(",")}`];
    });
    expect(direct).toEqual([]);
  });

  it("names only exceptions that still look identity up, each with a reason", () => {
    for (const [file, reason] of Object.entries(ALLOWED_ELSEWHERE)) {
      expect(lookupLines(file).length, file).toBeGreaterThan(0);
      expect(reason.length).toBeGreaterThan(20);
    }
  });
});
