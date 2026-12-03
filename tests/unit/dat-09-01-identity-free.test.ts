import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const page = vi.hoisted(() => ({ headers: new Headers(), createClient: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => page.headers }));
vi.mock("@/lib/supabase/server", () => ({ createClient: page.createClient }));

import { IDENTITY_UNAVAILABLE_HEADER, IDENTITY_UNAVAILABLE_SIGN_IN } from "@/lib/api-identity";
import { readAppIdentity } from "@/lib/app-identity";
import { IDENTITY_FREE_API_PATHS, updateSession } from "@/lib/supabase/middleware";

// The proxy runs the installed @supabase/ssr and auth-js; only the network is replaced.
const COOKIE = "sb-localhost-auth-token";
const userId = "11111111-1111-4111-8111-111111111111";
const b64u = (value: string) => Buffer.from(value).toString("base64url");
function session(expiresInSeconds: number) {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const jwt = [b64u('{"alg":"HS256","typ":"JWT"}'), b64u(JSON.stringify({ sub: userId, exp, session_id: "s1" })), "sig"].join(".");
  return {
    access_token: jwt, refresh_token: "rt", expires_at: exp, expires_in: expiresInSeconds,
    token_type: "bearer", user: { id: userId, aud: "authenticated" },
  };
}
const sessionCookie = (expiresInSeconds: number) => "base64-" + b64u(JSON.stringify(session(expiresInSeconds)));
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function stubAuthServer(routes: { user?: () => Response; token?: () => Response }) {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/token")) return (routes.token ?? (() => json(500, {})))();
    if (url.includes("/user")) return (routes.user ?? (() => json(500, {})))();
    return json(404, {});
  }));
}

function request(pathname: string, cookies: Record<string, string> = {}, extraHeaders: Record<string, string> = {}) {
  const cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ");
  return new NextRequest(`https://fuelwell.test${pathname}`, { headers: { ...(cookie ? { cookie } : {}), ...extraHeaders } });
}

function read(response: Response) {
  const setCookies = response.headers.getSetCookie();
  return {
    status: response.status,
    setCookies,
    writesSession: setCookies.some((cookie) => cookie.startsWith(`${COOKIE}=base64-`)),
    forwardedUnavailable: response.headers.get(`x-middleware-request-${IDENTITY_UNAVAILABLE_HEADER}`),
    forwardedCookie: response.headers.get("x-middleware-request-cookie") ?? "",
    passedThrough: response.headers.get("x-middleware-next") === "1",
  };
}

// Each outage leaves the proxy with an unverified session it must not act on.
const outages: Array<[string, number, { user?: () => Response; token?: () => Response }]> = [
  ["the token refresh fails", -100, { token: () => json(500, { msg: "boom" }) }],
  ["the user lookup fails", 3600, { user: () => json(500, { msg: "boom" }) }],
];

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("VERCEL_ENV", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  page.headers = new Headers();
  page.createClient.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each(outages)("when %s", (_name, expiresIn, authServer) => {
  const cookies = () => ({ [COOKIE]: sessionCookie(expiresIn), theme: "dark" });

  it.each([...IDENTITY_FREE_API_PATHS])("%s is let through with the session hidden and the cookie kept", async (pathname) => {
    stubAuthServer(authServer);
    const result = read(await updateSession(request(pathname, cookies())));
    expect(result).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, setCookies: [] });
    expect(result.forwardedCookie).toContain("theme=dark");
    expect(result.forwardedCookie).not.toContain(COOKIE);
  });

  it.each([
    "/api/food/photo-estimate", "/api/day-log", "/api/coach/turn", "/api/account/delete",
    "/api/signup/anything", "/api/food/barcode/", "/api",
  ])("%s still answers 503", async (pathname) => {
    stubAuthServer(authServer);
    const response = await updateSession(request(pathname, cookies()));
    expect(read(response)).toMatchObject({ status: 503, passedThrough: false, setCookies: [] });
    expect(await response.json()).not.toHaveProperty("signedIn");
  });

  it.each(["/login", "/login?error=auth_failed", "/signup", "/forgot-password", "/native-auth/callback"])(
    "%s renders as a sign-in page with the session hidden and the cookie kept", async (pathname) => {
      stubAuthServer(authServer);
      const result = read(await updateSession(request(pathname, cookies())));
      expect(result).toMatchObject({
        status: 200, passedThrough: true, forwardedUnavailable: IDENTITY_UNAVAILABLE_SIGN_IN, setCookies: [],
      });
      expect(result.forwardedCookie).toContain("theme=dark");
      expect(result.forwardedCookie).not.toContain(COOKIE);
    });

  it("an app page is still told that identity is unavailable and is never marked as a sign-in page", async () => {
    stubAuthServer(authServer);
    for (const pathname of ["/app/dashboard", "/app/login", "/callback"]) {
      expect(read(await updateSession(request(pathname, cookies()))).forwardedUnavailable).toBe("1");
    }
  });
});

describe("identity-free requests outside an outage", () => {
  it("a refresh that succeeded before the lookup failed still reaches the browser", async () => {
    stubAuthServer({ token: () => json(200, session(3600)), user: () => json(500, { msg: "boom" }) });
    for (const pathname of ["/api/signup", "/login"]) {
      const result = read(await updateSession(request(pathname, { [COOKIE]: sessionCookie(-100) })));
      // The refresh token was rotated: the browser needs the write even though the code behind does not see it.
      expect(result).toMatchObject({ status: 200, passedThrough: true, writesSession: true });
      expect(result.forwardedCookie).not.toContain(COOKIE);
    }
  });

  it("a verified session stays visible to them", async () => {
    stubAuthServer({ user: () => json(200, { id: userId, aud: "authenticated" }) });
    const result = read(await updateSession(request("/api/signup", { [COOKIE]: sessionCookie(3600) })));
    expect(result).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, setCookies: [] });
    expect(result.forwardedCookie).toContain(`${COOKIE}=base64-`);
  });

  it("a visitor cannot mark a request as a sign-in page", async () => {
    stubAuthServer({});
    const spoofed = request("/login", {}, { [IDENTITY_UNAVAILABLE_HEADER]: IDENTITY_UNAVAILABLE_SIGN_IN });
    expect(read(await updateSession(spoofed)).forwardedUnavailable).toBeNull();
  });
});

describe("readAppIdentity on a sign-in page while identity is unavailable", () => {
  it.each([
    ["a preview host", { VERCEL_ENV: "preview", FUELWELL_PREVIEW_MODE: "1" }, "fuelwell-preview.vercel.app"],
    ["a production host", { VERCEL_ENV: "production" }, "fuelwell.app"],
  ])("is anonymous on %s: no lookup, no account and no sample session", async (_name, env, host) => {
    Object.entries(env).forEach(([name, value]) => vi.stubEnv(name, value));
    page.headers = new Headers({ host, [IDENTITY_UNAVAILABLE_HEADER]: IDENTITY_UNAVAILABLE_SIGN_IN });
    await expect(readAppIdentity()).resolves.toEqual({ mode: "anonymous" });
    expect(page.createClient).not.toHaveBeenCalled();
  });
});

// A route on the list keeps running when the session could not be verified, so
// nothing it can reach may read the session.
describe("the identity-free list", () => {
  const root = process.cwd();
  const relative = (file: string) => path.relative(root, file);
  const IDENTITY_MODULES = ["src/lib/api-identity.ts", "src/lib/app-identity.ts"];
  const SESSION_CLIENT = "src/lib/supabase/server.ts";
  // The release operator check hands the session client an explicit bearer
  // token and never asks it for the cookie session.
  const BEARER_ONLY: Record<string, RegExp> = {
    "src/app/api/launch-preflight/route.ts":
      /const client = await createClient\(\);\s*const \{ data, error \} = await client\.auth\.getUser\(token\);/,
  };

  function resolveImport(from: string, specifier: string) {
    const base = specifier.startsWith("@/") ? path.join(root, "src", specifier.slice(2))
      : specifier.startsWith(".") ? path.resolve(path.dirname(from), specifier) : null;
    if (!base) return null;
    const found = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]
      .find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
    if (!found) throw new Error(`${relative(from)} imports ${specifier}, which this test cannot follow.`);
    return found;
  }

  // Every project file the route can load, with the files that import it.
  function importClosure(entry: string) {
    const importers = new Map<string, Set<string>>([[entry, new Set()]]);
    const pending = [entry];
    while (pending.length > 0) {
      const file = pending.pop()!;
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)["']([^"']+)["']/g)) {
        const target = resolveImport(file, match[1]);
        if (!target) continue;
        if (!importers.has(target)) {
          importers.set(target, new Set());
          pending.push(target);
        }
        importers.get(target)!.add(relative(file));
      }
    }
    return importers;
  }

  function identityReads(pathname: string) {
    const entry = path.join(root, "src/app", pathname, "route.ts");
    if (!existsSync(entry)) return [`${pathname} has no route file`];
    const problems: string[] = [];
    for (const [file, importers] of importClosure(entry)) {
      const name = relative(file);
      const source = readFileSync(file, "utf8");
      if (IDENTITY_MODULES.includes(name)) problems.push(`reaches ${name} through ${[...importers].join(", ")}`);
      if (name === SESSION_CLIENT) {
        for (const importer of importers) {
          if (!(importer in BEARER_ONLY)) problems.push(`${importer} imports the session client`);
        }
        continue;
      }
      if (name in BEARER_ONLY) {
        const bearerCall = BEARER_ONLY[name];
        if (!bearerCall.test(source) || source.match(/\bcreateClient\(/g)?.length !== 1 || source.match(/\bclient\./g)?.length !== 1) {
          problems.push(`${name} uses the session client for more than a bearer token check`);
        }
        continue;
      }
      if (/\.getUser\(|\.getSession\(|\.getClaims\(/.test(source)) problems.push(`${name} looks a session up`);
      if (/["']next\/headers["']/.test(source)) problems.push(`${name} reads request cookies or headers`);
    }
    return problems;
  }

  it.each([...IDENTITY_FREE_API_PATHS])("%s cannot reach an identity read", (pathname) => {
    expect(identityReads(pathname)).toEqual([]);
  });

  it("the check sees a route that does read identity", () => {
    expect(identityReads("/api/food/photo-estimate").join("\n")).toContain("reaches src/lib/api-identity.ts");
    expect(identityReads("/api/day-log").join("\n")).toContain("reaches src/lib/api-identity.ts");
    expect(identityReads("/api/coach/turn")).not.toEqual([]);
    expect(identityReads("/api/no-such-route")).toEqual(["/api/no-such-route has no route file"]);
  });
});
