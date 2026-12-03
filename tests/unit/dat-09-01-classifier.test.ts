import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthApiError, AuthSessionMissingError } from "@supabase/supabase-js";
import { classifyIdentityLookupFailure, IDENTITY_UNAVAILABLE_HEADER, lookUpIdentity } from "@/lib/api-identity";
import { updateSession } from "@/lib/supabase/middleware";

// The proxy runs the installed @supabase/ssr and auth-js; only the network is
// replaced, so each row is classified from the error the library really builds.
const COOKIE = "sb-localhost-auth-token";
const userId = "11111111-1111-4111-8111-111111111111";
const b64u = (value: string) => Buffer.from(value).toString("base64url");
function sessionCookie(expiresInSeconds: number) {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const jwt = [b64u('{"alg":"HS256","typ":"JWT"}'), b64u(JSON.stringify({ sub: userId, exp, session_id: "s1" })), "sig"].join(".");
  return "base64-" + b64u(JSON.stringify({
    access_token: jwt, refresh_token: "rt", expires_at: exp, expires_in: expiresInSeconds,
    token_type: "bearer", user: { id: userId, aud: "authenticated" },
  }));
}
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

type Endpoint = "user" | "token";
function stubAuthServer(endpoint: Endpoint, answer: () => Response) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    return url.includes(`/${endpoint}`) ? answer() : json(500, {});
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// An expired token makes the client refresh first, so the token endpoint answers.
const cookiesFor = (endpoint: Endpoint) => ({ [COOKIE]: sessionCookie(endpoint === "token" ? -100 : 3600) });
function request(path: string, cookies: Record<string, string> = {}) {
  const cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ");
  return new NextRequest(`https://fuelwell.test${path}`, { headers: cookie ? { cookie } : {} });
}
function read(response: Response) {
  const setCookies = response.headers.getSetCookie();
  return {
    status: response.status,
    location: response.headers.get("location"),
    setCookies,
    clearsSession: setCookies.some((cookie) => cookie.startsWith(`${COOKIE}=;`) && /Max-Age=0/i.test(cookie)),
    forwardedUnavailable: response.headers.get(`x-middleware-request-${IDENTITY_UNAVAILABLE_HEADER}`),
    forwardedCookie: response.headers.get("x-middleware-request-cookie"),
    passedThrough: response.headers.get("x-middleware-next") === "1",
  };
}

async function expectSignedOut(endpoint: Endpoint) {
  const page = read(await updateSession(request("/app/dashboard", cookiesFor(endpoint))));
  expect(page).toMatchObject({ status: 307, location: "https://fuelwell.test/login?redirect=%2Fapp%2Fdashboard", clearsSession: true });
  const api = read(await updateSession(request("/api/day-log", cookiesFor(endpoint))));
  expect(api).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, clearsSession: true });
  expect(api.forwardedCookie ?? "").not.toContain("base64-");
}

async function expectUnavailableAndSessionKept(endpoint: Endpoint) {
  const response = await updateSession(request("/api/day-log", cookiesFor(endpoint)));
  expect(read(response)).toMatchObject({ status: 503, passedThrough: false, setCookies: [] });
  expect(await response.json()).not.toHaveProperty("signedIn");
  const page = read(await updateSession(request("/app/dashboard", cookiesFor(endpoint))));
  expect(page).toMatchObject({ status: 200, location: null, passedThrough: true, forwardedUnavailable: "1", setCookies: [] });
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

const verdicts: Array<{ code: string; endpoint: Endpoint; status: number; message: string }> = [
  { code: "bad_jwt", endpoint: "user", status: 403, message: "invalid JWT: unable to parse or verify signature" },
  { code: "session_not_found", endpoint: "user", status: 403, message: "Session from session_id claim in JWT does not exist" },
  { code: "user_not_found", endpoint: "user", status: 403, message: "User from sub claim in JWT does not exist" },
  { code: "user_banned", endpoint: "user", status: 403, message: "User is banned" },
  { code: "session_expired", endpoint: "token", status: 400, message: "Invalid Refresh Token: Session Expired" },
  { code: "refresh_token_not_found", endpoint: "token", status: 400, message: "Invalid Refresh Token: Refresh Token Not Found" },
  { code: "refresh_token_already_used", endpoint: "token", status: 400, message: "Invalid Refresh Token: Already Used" },
];

describe.each(verdicts)("auth error code $code", ({ code, endpoint, status, message }) => {
  it("is a verdict on the session: signed out", () => {
    expect(classifyIdentityLookupFailure(new AuthApiError(message, status, code))).toBe("signed-out");
  });

  it("signs out and clears the cookie when the auth server sends it in the error_code field", async () => {
    stubAuthServer(endpoint, () => json(status, { code: status, error_code: code, msg: message }));
    await expectSignedOut(endpoint);
  });

  it("signs out and clears the cookie when the auth server sends it in the versioned code field", async () => {
    stubAuthServer(endpoint, () => json(status, { code, message }, { "x-supabase-api-version": "2024-01-01" }));
    await expectSignedOut(endpoint);
  });
});

describe("a 400, 401 or 403 that is not a verdict on the session", () => {
  it.each([
    ["401 with no code", new AuthApiError("Invalid API key", 401, undefined)],
    ["403 with no code", new AuthApiError("Forbidden", 403, undefined)],
    ["400 with no code", new AuthApiError("Invalid Refresh Token: Refresh Token Not Found", 400, undefined)],
    ["400 validation_failed", new AuthApiError("refresh_token required", 400, "validation_failed")],
    ["401 no_authorization", new AuthApiError("This endpoint requires a Bearer token", 401, "no_authorization")],
    ["403 insufficient_aal", new AuthApiError("AAL2 required", 403, "insufficient_aal")],
    ["a verdict code on another error class", { name: "SomeOtherError", status: 403, code: "bad_jwt" }],
    ["a code that is not a string", { name: "AuthApiError", status: 403, code: 403 }],
  ])("reads %s as unavailable", (_name, error) => {
    expect(classifyIdentityLookupFailure(error)).toBe("unavailable");
  });

  const answers: Array<[string, Endpoint, () => Response]> = [
    ["the gateway's 401 for a wrong API key on the user lookup", "user",
      () => json(401, { message: "Invalid API key", hint: "Double check your Supabase `anon` or `service_role` API key." })],
    ["the gateway's 401 for a wrong API key on refresh", "token", () => json(401, { message: "Invalid API key" })],
    ["a firewall's 403 JSON answer with no auth error code", "user", () => json(403, { error: "Forbidden" })],
    ["a 400 validation_failed on refresh", "token",
      () => json(400, { code: 400, error_code: "validation_failed", msg: "refresh_token required" })],
    ["a 400 on refresh that carries no code", "token",
      () => json(400, { error: "invalid_grant", error_description: "Invalid Refresh Token: Refresh Token Not Found" })],
    ["a 401 no_authorization", "user",
      () => json(401, { code: 401, error_code: "no_authorization", msg: "This endpoint requires a Bearer token" })],
  ];
  it.each(answers)("keeps the session and answers unavailable for %s", async (_name, endpoint, answer) => {
    stubAuthServer(endpoint, answer);
    await expectUnavailableAndSessionKept(endpoint);
  });
});

describe("a missing session", () => {
  it("is signed out by its class, which carries no code", () => {
    const missing = new AuthSessionMissingError();
    expect(missing.code).toBeUndefined();
    expect(classifyIdentityLookupFailure(missing)).toBe("signed-out");
  });

  it("is signed out without asking the auth server when there is no cookie", async () => {
    const fetchMock = stubAuthServer("user", () => json(500, {}));
    const page = read(await updateSession(request("/app/dashboard")));
    expect(page).toMatchObject({ status: 307, location: "https://fuelwell.test/login?redirect=%2Fapp%2Fdashboard", setCookies: [] });
    expect(read(await updateSession(request("/api/day-log")))).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is signed out, and the cookie cleared, when the stored session holds no tokens", async () => {
    const fetchMock = stubAuthServer("user", () => json(500, {}));
    const empty = { [COOKIE]: "base64-" + b64u(JSON.stringify({ user: { id: userId } })) };
    const api = read(await updateSession(request("/api/day-log", empty)));
    expect(api).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, clearsSession: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a lookup result that is not a verified user", () => {
  const client = (result: unknown) => ({ auth: { getUser: async () => result } }) as unknown as Parameters<typeof lookUpIdentity>[0];

  it.each([
    ["a user with a session-missing error", { data: { user: { id: userId } }, error: new AuthSessionMissingError() }],
    ["a user with a verdict error", { data: { user: { id: userId } }, error: new AuthApiError("invalid JWT", 403, "bad_jwt") }],
    ["a user with an outage error", { data: { user: { id: userId } }, error: new Error("stale") }],
    ["a user with no id", { data: { user: {} }, error: null }],
    ["a user with an empty id", { data: { user: { id: "" } }, error: null }],
  ])("reads %s as unavailable, never as verified and never as signed out", async (_name, result) => {
    expect((await lookUpIdentity(client(result))).status).toBe("unavailable");
  });

  it("answers unavailable and keeps the session when the user lookup returns 200 with no user in it", async () => {
    stubAuthServer("user", () => json(200, {}));
    await expectUnavailableAndSessionKept("user");
  });
});
