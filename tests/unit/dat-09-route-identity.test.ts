import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";

const jar = new Map<string, string>();
const config = vi.hoisted(() => ({ present: true }));
const mocks = vi.hoisted(() => ({
  loadRecentMessages: vi.fn(),
  loadRecentCoachUploadedArtifacts: vi.fn(),
  checkPhotoNetworkLimit: vi.fn(),
  estimateFromImage: vi.fn(),
}));

// The real @supabase/ssr and auth-js run against a cookie jar; only the cookie
// store, the network and the code behind the identity check are replaced.
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => createServerClient("http://localhost:54321", "anon", {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  }),
}));
vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => config.present, isPreviewHost: () => false }));
vi.mock("@/lib/coach/persistence", () => ({
  loadRecentMessages: mocks.loadRecentMessages,
  loadRecentCoachUploadedArtifacts: mocks.loadRecentCoachUploadedArtifacts,
}));
vi.mock("@/lib/coach/photo-network-limit", () => ({ checkPhotoNetworkLimit: mocks.checkPhotoNetworkLimit }));
vi.mock("@/lib/food/photo-estimate", () => ({
  estimateFromDescription: () => [],
  estimateFromImage: mocks.estimateFromImage,
}));

import { GET as historyGet, DELETE as historyDelete } from "@/app/api/coach/history/route";
import { GET as artifactsGet } from "@/app/api/coach/artifacts/route";
import { POST as photoPost } from "@/app/api/food/photo-estimate/route";

const COOKIE = "sb-localhost-auth-token";
const userId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const image = "data:image/png;base64,aaaa";
const b64u = (value: string) => Buffer.from(value).toString("base64url");
function sessionCookie() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = [b64u('{"alg":"HS256","typ":"JWT"}'), b64u(JSON.stringify({ sub: userId, exp, session_id: "s1" })), "sig"].join(".");
  return "base64-" + b64u(JSON.stringify({
    access_token: jwt, refresh_token: "rt", expires_at: exp, expires_in: 3600,
    token_type: "bearer", user: { id: userId },
  }));
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let requests: { method: string; url: string }[] = [];
function stubAuthServer(user: () => Response) {
  requests = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    requests.push({ method: init?.method ?? (input instanceof Request ? input.method : "GET"), url });
    if (url.includes("/auth/v1/user")) return user();
    if (url.includes("/rest/v1/")) return new Response(null, { status: 204 });
    return json(404, {});
  }));
}
const dataRequests = () => requests.filter(({ url }) => !url.includes("/auth/v1/"));

// Every request names another account wherever a caller could put one.
const spoof = `userId=${otherUserId}&user_id=${otherUserId}`;
const photoRequest = () => new Request(`https://fuelwell.test/api/food/photo-estimate?${spoof}`, {
  method: "POST",
  headers: { "content-type": "application/json", "idempotency-key": "key-1" },
  body: JSON.stringify({ imageDataUrl: image, userId: otherUserId, user_id: otherUserId }),
});
const routes = [
  {
    name: "coach/history GET",
    call: () => historyGet(new Request(`https://fuelwell.test/api/coach/history?${spoof}`)),
    signedOut: { status: 200, body: { signedIn: false, userId: null, conversationId: null, messages: [] } },
  },
  {
    name: "coach/history DELETE",
    call: () => historyDelete(new Request(`https://fuelwell.test/api/coach/history?${spoof}`, {
      method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ user_id: otherUserId }),
    })),
    signedOut: { status: 200, body: { signedIn: false } },
  },
  {
    name: "coach/artifacts GET",
    call: () => artifactsGet(),
    signedOut: { status: 200, body: { signedIn: false, artifacts: [], storageConfigured: true } },
  },
  {
    name: "food/photo-estimate POST",
    call: () => photoPost(photoRequest()),
    signedOut: { status: 401, body: { error: "Sign in to analyze a meal photo." } },
  },
];

function expectNothingBehindTheIdentityCheck() {
  for (const [name, mock] of Object.entries(mocks)) expect(mock, name).not.toHaveBeenCalled();
  expect(dataRequests()).toEqual([]);
}

beforeEach(() => {
  jar.clear();
  config.present = true;
  vi.resetAllMocks();
  vi.stubEnv("PHOTO_LOGGING_ENABLED", "true");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each(routes)("$name", ({ call, signedOut }) => {
  it.each([
    ["500", () => json(500, { msg: "boom" })],
    ["429", () => json(429, { code: 429, error_code: "over_request_rate_limit", msg: "rate limit" })],
    ["a 500 with an HTML body", () => new Response("<html>oops</html>", { status: 500 })],
    ["a network failure", () => { throw new TypeError("fetch failed"); }],
  ])("answers 503 and touches nothing when the identity lookup is answered with %s", async (_name, user) => {
    jar.set(COOKIE, sessionCookie());
    stubAuthServer(user);
    const response = await call();
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).not.toHaveProperty("signedIn");
    expect(body.error).toMatch(/identity is unavailable/i);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expectNothingBehindTheIdentityCheck();
    expect(jar.has(COOKIE)).toBe(true);
  });

  it("keeps its signed-out answer when there is no session", async () => {
    stubAuthServer(() => json(500, {}));
    const response = await call();
    expect(response.status).toBe(signedOut.status);
    await expect(response.json()).resolves.toEqual(signedOut.body);
    expectNothingBehindTheIdentityCheck();
  });

  it("keeps its signed-out answer when the auth server rejects the token", async () => {
    jar.set(COOKIE, sessionCookie());
    stubAuthServer(() => json(403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT" }));
    const response = await call();
    expect(response.status).toBe(signedOut.status);
    await expect(response.json()).resolves.toEqual(signedOut.body);
    expectNothingBehindTheIdentityCheck();
  });
});

describe("a verified session uses the session's user id only", () => {
  beforeEach(() => {
    jar.set(COOKIE, sessionCookie());
    stubAuthServer(() => json(200, { id: userId, aud: "authenticated" }));
  });

  it("coach/history GET loads the session user's conversation", async () => {
    mocks.loadRecentMessages.mockResolvedValue({ conversationId: "c1", messages: [], hasMore: false, nextBefore: null });
    const response = await historyGet(new Request(`https://fuelwell.test/api/coach/history?${spoof}&before=2026-06-15T00:00:00Z&limit=5`));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      signedIn: true, userId, conversationId: "c1", messages: [], hasMore: false, nextBefore: null,
    });
    expect(mocks.loadRecentMessages).toHaveBeenCalledTimes(1);
    expect(mocks.loadRecentMessages.mock.calls[0].slice(1)).toEqual([userId, { before: "2026-06-15T00:00:00Z", limit: 5 }]);
  });

  it("coach/history DELETE archives the session user's conversations", async () => {
    const response = await routes[1].call();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ signedIn: true, archived: true });
    const writes = dataRequests();
    expect(writes).toHaveLength(1);
    expect(writes[0].method).toBe("PATCH");
    expect(new URL(writes[0].url).pathname).toBe("/rest/v1/coach_conversations");
    expect(new URL(writes[0].url).searchParams.get("user_id")).toBe(`eq.${userId}`);
  });

  it("coach/history DELETE refuses a request opened by another account", async () => {
    const response = await historyDelete(new Request("https://fuelwell.test/api/coach/history", {
      method: "DELETE", headers: { "x-fuelwell-expected-owner": otherUserId },
    }));
    expect(response.status).toBe(409);
    expect(dataRequests()).toEqual([]);
  });

  it("coach/artifacts GET lists the session user's uploads", async () => {
    mocks.loadRecentCoachUploadedArtifacts.mockResolvedValue([{ id: "a1" }]);
    const response = await artifactsGet();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ signedIn: true, artifacts: [{ id: "a1" }], storageConfigured: true });
    expect(mocks.loadRecentCoachUploadedArtifacts).toHaveBeenCalledTimes(1);
    expect(mocks.loadRecentCoachUploadedArtifacts.mock.calls[0][1]).toBe(userId);
  });

  it("food/photo-estimate POST meters and estimates for the session user", async () => {
    mocks.estimateFromImage.mockResolvedValue({ enabled: true, candidates: [], reviewRequired: true, sourceNote: "AI photo estimate." });
    const response = await photoPost(photoRequest());
    expect(response.status).toBe(200);
    expect(mocks.checkPhotoNetworkLimit).toHaveBeenCalledTimes(1);
    expect(mocks.checkPhotoNetworkLimit.mock.calls[0][1]).toBe(userId);
    expect(mocks.estimateFromImage).toHaveBeenCalledWith({ dataUrl: image, description: undefined }, userId, "key-1");
  });
});

describe("without Supabase configuration", () => {
  it.each([
    [routes[0].name, routes[0].call, 200, routes[0].signedOut.body],
    [routes[1].name, routes[1].call, 200, routes[1].signedOut.body],
    [routes[2].name, routes[2].call, 200, { signedIn: false, artifacts: [], storageConfigured: false }],
    [routes[3].name, routes[3].call, 503, { error: "Photo analysis is temporarily unavailable. Try again later." }],
  ])("%s keeps its answer and looks nothing up", async (_name, call, status, body) => {
    config.present = false;
    jar.set(COOKIE, sessionCookie());
    stubAuthServer(() => json(200, { id: userId, aud: "authenticated" }));
    const response = await call();
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual(body);
    expect(requests).toEqual([]);
    for (const [name, mock] of Object.entries(mocks)) expect(mock, name).not.toHaveBeenCalled();
  });
});
