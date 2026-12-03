import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createChunks } from "@supabase/ssr";
import { IDENTITY_UNAVAILABLE_HEADER } from "@/lib/api-identity";
import { updateSession } from "@/lib/supabase/middleware";

// Nothing in the auth stack is mocked except the network: the proxy runs the
// installed @supabase/ssr and auth-js, so these tests see the same cookie
// writes a deployed proxy would make.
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

type AuthServer = { user?: () => Response; token?: () => Response };
function stubAuthServer(routes: AuthServer) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/token")) return (routes.token ?? (() => json(500, {})))();
    if (url.includes("/user")) return (routes.user ?? (() => json(500, {})))();
    return json(404, {});
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function request(path: string, cookies: Record<string, string> = {}, extraHeaders: Record<string, string> = {}) {
  const cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ");
  return new NextRequest(`https://fuelwell.test${path}`, { headers: { ...(cookie ? { cookie } : {}), ...extraHeaders } });
}

function read(response: Response) {
  const setCookies = response.headers.getSetCookie();
  return {
    status: response.status,
    location: response.headers.get("location"),
    setCookies,
    clearsSession: setCookies.some((cookie) => cookie.startsWith(`${COOKIE}=;`) && /Max-Age=0/i.test(cookie)),
    writesSession: setCookies.some((cookie) => cookie.startsWith(`${COOKIE}=base64-`)),
    forwardedUnavailable: response.headers.get(`x-middleware-request-${IDENTITY_UNAVAILABLE_HEADER}`),
    forwardedCookie: response.headers.get("x-middleware-request-cookie"),
    passedThrough: response.headers.get("x-middleware-next") === "1",
  };
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("VERCEL_ENV", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("proxy session handling", () => {
  it("treats no session as signed out without asking the auth server", async () => {
    const fetchMock = stubAuthServer({});
    const page = read(await updateSession(request("/app/dashboard")));
    expect(page).toMatchObject({ status: 307, location: "https://fuelwell.test/login?redirect=%2Fapp%2Fdashboard", setCookies: [] });
    const api = read(await updateSession(request("/api/day-log")));
    expect(api).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, setCookies: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes a verified session through untouched", async () => {
    stubAuthServer({ user: () => json(200, { id: userId, aud: "authenticated" }) });
    for (const path of ["/app/dashboard", "/api/day-log"]) {
      const result = read(await updateSession(request(path, { [COOKIE]: sessionCookie(3600) })));
      expect(result).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, setCookies: [] });
    }
  });

  it("passes a verified session split across cookie chunks through untouched", async () => {
    stubAuthServer({ user: () => json(200, { id: userId, aud: "authenticated" }) });
    // Long enough for the real chunker to cut it, with multi-byte characters so
    // a chunk decoded on its own would not be valid.
    const stored = { ...session(3600), user: { id: userId, aud: "authenticated", user_metadata: { name: "Zoë Åström ".repeat(400) } } };
    const chunks = createChunks(COOKIE, "base64-" + b64u(JSON.stringify(stored)));
    expect(chunks.length).toBeGreaterThan(1);
    const cookies = Object.fromEntries(chunks.map(({ name, value }) => [name, value]));
    for (const path of ["/app/dashboard", "/api/day-log"]) {
      const result = read(await updateSession(request(path, cookies)));
      expect(result).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, setCookies: [] });
    }
  });

  describe.each([
    ["HTTP 500", () => json(500, { msg: "boom" })],
    ["HTTP 500 with an HTML body", () => new Response("<html>oops</html>", { status: 500 })],
    ["HTTP 429", () => json(429, { code: 429, error_code: "over_request_rate_limit", msg: "rate limit" })],
  ])("when the token refresh answers %s", (_name, token) => {
    it("answers an API request with 503 and keeps the session cookie", async () => {
      stubAuthServer({ token });
      const response = await updateSession(request("/api/day-log", { [COOKIE]: sessionCookie(-100) }));
      const result = read(response);
      expect(result).toMatchObject({ status: 503, passedThrough: false, setCookies: [] });
      expect(response.headers.get("cache-control")).toBe("no-store");
      const body = await response.json();
      expect(body).toHaveProperty("error");
      expect(body).not.toHaveProperty("signedIn");
    });

    it("does not send a page to /login, keeps the session cookie and tells the page identity is unavailable", async () => {
      stubAuthServer({ token });
      const result = read(await updateSession(request("/app/dashboard", { [COOKIE]: sessionCookie(-100) })));
      expect(result).toMatchObject({ status: 200, location: null, passedThrough: true, forwardedUnavailable: "1", setCookies: [] });
    });

    it("hides the session from code behind the proxy so a second failed refresh cannot clear it there", async () => {
      stubAuthServer({ token });
      const result = read(await updateSession(request("/app/update-password", { [COOKIE]: sessionCookie(-100), theme: "dark" })));
      expect(result.setCookies).toEqual([]);
      expect(result.forwardedCookie).toContain("theme=dark");
      expect(result.forwardedCookie).not.toContain("base64-");
    });
  });

  it.each([
    ["HTTP 500", () => json(500, { msg: "boom" })],
    ["a network failure", () => { throw new TypeError("fetch failed"); }],
    ["401", () => json(401, { msg: "unauthorized" })],
  ])("keeps the session when the user lookup itself fails with %s", async (_name, user) => {
    stubAuthServer({ user });
    const cookies = { [COOKIE]: sessionCookie(3600) };
    expect(read(await updateSession(request("/api/day-log", cookies)))).toMatchObject({ status: 503, setCookies: [] });
    const page = read(await updateSession(request("/app/dashboard", cookies)));
    expect(page).toMatchObject({ status: 200, location: null, forwardedUnavailable: "1", setCookies: [] });
    // Nothing was removed, so the same still-valid token stays visible to the page.
    expect(page.forwardedCookie).toContain("base64-");
  });

  it("keeps a refreshed session when the lookup after a successful refresh fails", async () => {
    stubAuthServer({ token: () => json(200, session(3600)), user: () => json(500, { msg: "boom" }) });
    const result = read(await updateSession(request("/api/day-log", { [COOKIE]: sessionCookie(-100) })));
    // The refresh token was rotated: dropping this write would end the session.
    expect(result).toMatchObject({ status: 503, writesSession: true, clearsSession: false });
  });

  it("ignores an identity-unavailable header sent by the client", async () => {
    stubAuthServer({ user: () => json(200, { id: userId, aud: "authenticated" }) });
    const spoofed = request("/app/dashboard", { [COOKIE]: sessionCookie(3600) }, { [IDENTITY_UNAVAILABLE_HEADER]: "1" });
    expect(read(await updateSession(spoofed)).forwardedUnavailable).toBeNull();
    const signedOut = request("/api/day-log", {}, { [IDENTITY_UNAVAILABLE_HEADER]: "1" });
    expect(read(await updateSession(signedOut))).toMatchObject({ status: 200, forwardedUnavailable: null });
  });

  it("signs out and clears the cookie when the refresh token is rejected (400 refresh_token_not_found)", async () => {
    const token = () => json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
    stubAuthServer({ token });
    const page = read(await updateSession(request("/app/dashboard", { [COOKIE]: sessionCookie(-100) })));
    expect(page).toMatchObject({ status: 307, location: "https://fuelwell.test/login?redirect=%2Fapp%2Fdashboard", clearsSession: true });
    const api = read(await updateSession(request("/api/day-log", { [COOKIE]: sessionCookie(-100) })));
    expect(api).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, clearsSession: true });
    expect(api.forwardedCookie ?? "").not.toContain("base64-");
  });

  it.each([
    ["403 bad_jwt", () => json(403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT" })],
    ["403 user_not_found", () => json(403, { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" })],
    ["403 session_not_found", () => json(403, { code: 403, error_code: "session_not_found", msg: "Session does not exist" })],
  ])("signs out and clears the cookie when the auth server rejects the token with %s", async (_name, user) => {
    stubAuthServer({ user });
    const cookies = { [COOKIE]: sessionCookie(3600) };
    const page = read(await updateSession(request("/app/dashboard", cookies)));
    expect(page).toMatchObject({ status: 307, clearsSession: true });
    expect(page.location).toContain("/login");
    const api = read(await updateSession(request("/api/day-log", cookies)));
    expect(api).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, clearsSession: true });
    expect(api.forwardedCookie ?? "").not.toContain("base64-");
  });

  it("signs out and clears a session cookie that cannot be decoded, chunks included", async () => {
    const fetchMock = stubAuthServer({});
    const cookies = { [`${COOKIE}.0`]: "base64-@@@@", [`${COOKIE}.1`]: "@@@@", [`${COOKIE}-code-verifier`]: "keep", theme: "dark" };
    const result = read(await updateSession(request("/api/day-log", cookies)));
    expect(result).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null });
    expect(result.setCookies.filter((cookie) => /Max-Age=0/i.test(cookie)).map((cookie) => cookie.split("=")[0]).sort())
      .toEqual([`${COOKIE}.0`, `${COOKIE}.1`]);
    expect(result.forwardedCookie).toContain("theme=dark");
    expect(result.forwardedCookie).toContain(`${COOKIE}-code-verifier=keep`);
    expect(result.forwardedCookie).not.toContain("@@@@");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the sample session on a preview host only to a visitor with no session, never on a failed lookup", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "1");
    stubAuthServer({ token: () => json(500, { msg: "boom" }) });
    expect(read(await updateSession(request("/app/dashboard")))).toMatchObject({ status: 200, forwardedUnavailable: null });
    const failed = read(await updateSession(request("/app/dashboard", { [COOKIE]: sessionCookie(-100) })));
    expect(failed).toMatchObject({ status: 200, forwardedUnavailable: "1", setCookies: [] });
  });
});
