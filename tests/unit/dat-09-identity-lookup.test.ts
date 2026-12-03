import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthApiError,
  AuthError,
  AuthImplicitGrantRedirectError,
  AuthInvalidCredentialsError,
  AuthInvalidJwtError,
  AuthInvalidTokenResponseError,
  AuthPKCECodeVerifierMissingError,
  AuthPKCEGrantCodeExchangeError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthUnknownError,
  AuthWeakPasswordError,
  CustomAuthError,
} from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const jar = new Map<string, string>();

// The real @supabase/ssr and auth-js run against a cookie jar; only the cookie
// store and the network are replaced.
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => createServerClient("http://localhost:54321", "anon", {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  }),
}));
vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true, isPreviewHost: () => false }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { classifyIdentityLookupFailure, readApiIdentity } from "@/lib/api-identity";
import { readAppIdentity } from "@/lib/app-identity";

const COOKIE = "sb-localhost-auth-token";
const userId = "11111111-1111-4111-8111-111111111111";
const b64u = (value: string) => Buffer.from(value).toString("base64url");
function sessionCookie(expiresInSeconds: number, accessToken?: string) {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const jwt = [b64u('{"alg":"HS256","typ":"JWT"}'), b64u(JSON.stringify({ sub: userId, exp, session_id: "s1" })), "sig"].join(".");
  return "base64-" + b64u(JSON.stringify({
    access_token: accessToken ?? jwt, refresh_token: "rt", expires_at: exp, expires_in: expiresInSeconds,
    token_type: "bearer", user: { id: userId },
  }));
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function stubAuthServer(routes: { user?: () => Response; token?: () => Response }) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/token")) return (routes.token ?? (() => json(500, {})))();
    if (url.includes("/user")) return (routes.user ?? (() => json(500, {})))();
    return json(404, {});
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  jar.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("classifyIdentityLookupFailure", () => {
  it.each([
    ["no error at all", undefined],
    ["AuthSessionMissingError", new AuthSessionMissingError()],
    ["a session-missing error from a test double", { name: "AuthSessionMissingError" }],
    ["AuthApiError 400 invalid grant", new AuthApiError("Invalid Refresh Token: Refresh Token Not Found", 400, "refresh_token_not_found")],
    ["AuthApiError 401", new AuthApiError("This endpoint requires a Bearer token", 401, "no_authorization")],
    ["AuthApiError 403 bad_jwt", new AuthApiError("invalid JWT", 403, "bad_jwt")],
    ["AuthApiError 403 user_not_found", new AuthApiError("User from sub claim in JWT does not exist", 403, "user_not_found")],
    ["AuthInvalidJwtError", new AuthInvalidJwtError("Invalid JWT structure")],
  ])("reads %s as signed out", (_name, error) => {
    expect(classifyIdentityLookupFailure(error)).toBe("signed-out");
  });

  it.each([
    ["AuthRetryableFetchError (network)", new AuthRetryableFetchError("fetch failed", 0)],
    ["AuthRetryableFetchError 502", new AuthRetryableFetchError("Bad Gateway", 502)],
    ["AuthRetryableFetchError 503", new AuthRetryableFetchError("Service Unavailable", 503)],
    ["AuthRetryableFetchError 504", new AuthRetryableFetchError("Gateway Timeout", 504)],
    ["AuthApiError 500", new AuthApiError("Internal Server Error", 500, "unexpected_failure")],
    ["AuthApiError 429", new AuthApiError("Rate limit reached", 429, "over_request_rate_limit")],
    ["AuthApiError 404", new AuthApiError("no Route matched", 404, undefined)],
    ["AuthApiError 408", new AuthApiError("Request Timeout", 408, "request_timeout")],
    ["AuthUnknownError", new AuthUnknownError("Unexpected token < in JSON", new SyntaxError("bad body"))],
    ["AuthInvalidTokenResponseError", new AuthInvalidTokenResponseError()],
    ["AuthError", new AuthError("auth failed", 500, "unexpected")],
    ["CustomAuthError", new CustomAuthError("custom", "MyAuthError", 400, "custom_code")],
    ["AuthInvalidCredentialsError", new AuthInvalidCredentialsError("Email or password is incorrect")],
    ["AuthImplicitGrantRedirectError", new AuthImplicitGrantRedirectError("redirect failed")],
    ["AuthPKCEGrantCodeExchangeError", new AuthPKCEGrantCodeExchangeError("exchange failed")],
    ["AuthPKCECodeVerifierMissingError", new AuthPKCECodeVerifierMissingError()],
    ["AuthWeakPasswordError", new AuthWeakPasswordError("weak", 422, ["length"])],
    ["a plain Error", new Error("identity unavailable")],
    ["a TypeError from fetch", new TypeError("fetch failed")],
    ["a timeout", new DOMException("The operation timed out.", "TimeoutError")],
    ["a non-error value", "boom"],
    ["an error with a signed-out status but another name", { name: "SomeOtherError", status: 401 }],
  ])("reads %s as unavailable", (_name, error) => {
    expect(classifyIdentityLookupFailure(error)).toBe("unavailable");
  });
});

describe("readApiIdentity and readAppIdentity against the installed auth client", () => {
  // React's cache() only memoizes inside a request, so each call here looks the session up again.
  async function both() {
    const api = (await readApiIdentity()).status;
    const page = await readAppIdentity().then((identity) => identity.mode, () => "unavailable");
    return { api, page };
  }

  it("agree that no session cookie is signed out", async () => {
    const fetchMock = stubAuthServer({});
    expect(await both()).toEqual({ api: "signed-out", page: "anonymous" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("agree that a verified session is authenticated", async () => {
    jar.set(COOKIE, sessionCookie(3600));
    stubAuthServer({ user: () => json(200, { id: userId, aud: "authenticated" }) });
    expect(await both()).toEqual({ api: "authenticated", page: "authenticated" });
  });

  it.each([
    ["403 bad_jwt", () => json(403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT" })],
    ["403 user_not_found", () => json(403, { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" })],
    ["401 with no code", () => json(401, { msg: "unauthorized" })],
    ["403 session_not_found", () => json(403, { code: 403, error_code: "session_not_found", msg: "Session does not exist" })],
  ])("agree that a token the auth server rejects with %s is signed out, not a 503", async (_name, user) => {
    jar.set(COOKIE, sessionCookie(3600));
    stubAuthServer({ user });
    expect(await both()).toEqual({ api: "signed-out", page: "anonymous" });
  });

  it("agree that a malformed access token the auth server refuses is signed out", async () => {
    jar.set(COOKIE, sessionCookie(3600, "not-a-jwt"));
    stubAuthServer({ user: () => json(403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT: token is malformed" }) });
    expect(await both()).toEqual({ api: "signed-out", page: "anonymous" });
  });

  it("agree that a refresh token the auth server rejects is signed out", async () => {
    jar.set(COOKIE, sessionCookie(-100));
    stubAuthServer({
      token: () => json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" }),
    });
    expect((await readApiIdentity()).status).toBe("signed-out");
  });

  it.each([
    ["500", () => json(500, { msg: "boom" })],
    ["429", () => json(429, { code: 429, error_code: "over_request_rate_limit", msg: "rate limit" })],
    ["a 500 with an HTML body", () => new Response("<html>oops</html>", { status: 500 })],
    ["a network failure", () => { throw new TypeError("fetch failed"); }],
  ])("agree that a lookup answered with %s is unavailable", async (_name, user) => {
    jar.set(COOKIE, sessionCookie(3600));
    stubAuthServer({ user });
    expect(await both()).toEqual({ api: "unavailable", page: "unavailable" });
    expect(jar.has(COOKIE)).toBe(true);
  });
});
