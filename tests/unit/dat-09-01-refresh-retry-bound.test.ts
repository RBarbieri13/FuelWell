import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { IDENTITY_UNAVAILABLE_HEADER } from "@/lib/api-identity";
import { updateSession } from "@/lib/supabase/middleware";

// The proxy runs the installed @supabase/ssr and auth-js on fake timers; only
// the network is replaced. Unbounded, the library retries a refresh that fails
// this way for 25 seconds and 8 calls before the proxy can answer.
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
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function stubAuthServer(token: (call: number) => Response | Promise<Response>) {
  let tokenCalls = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/token")) return token(++tokenCalls);
    if (url.includes("/user")) return json(200, { id: userId, aud: "authenticated" });
    return json(404, {});
  }));
  return () => tokenCalls;
}

// Starts a request with an expired token and reports whether the proxy has answered yet.
function start(pathname: string) {
  const cookie = `${COOKIE}=base64-${b64u(JSON.stringify(session(-100)))}`;
  const state: { response?: Response } = {};
  void updateSession(new NextRequest(`https://fuelwell.test${pathname}`, { headers: { cookie } }))
    .then((response) => { state.response = response; });
  return state;
}

function read(response: Response) {
  const setCookies = response.headers.getSetCookie();
  return {
    status: response.status,
    setCookies,
    writesSession: setCookies.some((value) => value.startsWith(`${COOKIE}=base64-`)),
    forwardedUnavailable: response.headers.get(`x-middleware-request-${IDENTITY_UNAVAILABLE_HEADER}`),
    passedThrough: response.headers.get("x-middleware-next") === "1",
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("VERCEL_ENV", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each([
  ["HTTP 502", () => new Response("Bad Gateway", { status: 502 })],
  ["HTTP 503", () => json(503, { msg: "unavailable" })],
  ["HTTP 504", () => new Response("Gateway Timeout", { status: 504 })],
  ["a network failure", () => { throw new TypeError("fetch failed"); }],
])("when every token refresh fails with %s", (_name, token) => {
  it("answers an API request unavailable within two seconds, keeps the cookie and stops retrying", async () => {
    const tokenCalls = stubAuthServer(token);
    const request = start("/api/day-log");
    await vi.advanceTimersByTimeAsync(2000);
    expect(request.response).toBeDefined();
    expect(read(request.response!)).toMatchObject({ status: 503, passedThrough: false, setCookies: [] });
    expect(tokenCalls()).toBe(4);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tokenCalls()).toBe(4);
  });

  it("tells a page identity is unavailable within two seconds and keeps the cookie", async () => {
    stubAuthServer(token);
    const request = start("/app/dashboard");
    await vi.advanceTimersByTimeAsync(2000);
    expect(request.response).toBeDefined();
    expect(read(request.response!)).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: "1", setCookies: [] });
  });
});

describe("a refresh that succeeds", () => {
  it("is still retried inside the budget, and the rotated session reaches the browser", async () => {
    const tokenCalls = stubAuthServer((call) => (call < 3 ? json(503, {}) : json(200, session(3600))));
    const request = start("/api/day-log");
    await vi.advanceTimersByTimeAsync(2000);
    expect(tokenCalls()).toBe(3);
    expect(read(request.response!)).toMatchObject({ status: 200, passedThrough: true, forwardedUnavailable: null, writesSession: true });
  });

  it("is never cut short, however late the auth server answers", async () => {
    stubAuthServer(async () => {
      await sleep(5000);
      return json(200, session(3600));
    });
    const request = start("/api/day-log");
    await vi.advanceTimersByTimeAsync(4000);
    expect(request.response).toBeUndefined();
    await vi.advanceTimersByTimeAsync(2000);
    expect(read(request.response!)).toMatchObject({ status: 200, passedThrough: true, writesSession: true });
  });
});
