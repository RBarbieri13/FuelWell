import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ rpc: vi.fn(), create: vi.fn(), latest: vi.fn(), createClient: vi.fn(), est: vi.fn(), update: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: m.rpc, from: () => m.from() }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: m.createClient }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("photo route (SEC-03)", () => {
  const img = "data:image/png;base64,aaaa";
  const req = (body: BodyInit, headers: HeadersInit = {}) => new Request("https://t.test/api/food/photo-estimate", { method: "POST", headers: { "content-type": "application/json", ...headers }, body });
  async function load() {
    vi.resetModules();
    vi.doMock("@/lib/food/photo-estimate", () => ({ estimateFromDescription: () => [], estimateFromImage: m.est }));
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://s.test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "a");
    return (await import("@/app/api/food/photo-estimate/route")).POST;
  }
  beforeEach(() => { m.est.mockReset(); m.createClient.mockReset(); m.rpc.mockReset(); });
  it("chunked oversized body without Content-Length is refused 413 before auth", async () => {
    vi.stubEnv("PHOTO_LOGGING_ENABLED", "true");
    const POST = await load();
    const big = "x".repeat(7_100_000);
    const stream = new ReadableStream({ start(c) { const e = new TextEncoder(); c.enqueue(e.encode('{"imageDataUrl":"')); for (let i = 0; i < 71; i++) c.enqueue(e.encode(big.slice(0, 100_000))); c.enqueue(e.encode('"}')); c.close(); } });
    const r = new Request("https://t.test/x", { method: "POST", body: stream, duplex: "half", headers: { "content-type": "application/json" } } as RequestInit);
    expect(r.headers.get("content-length")).toBeNull();
    expect((await POST(r)).status).toBe(413);
    expect(m.createClient).not.toHaveBeenCalled(); expect(m.est).not.toHaveBeenCalled();
  });
  it("kill switch unset: no auth, no model", async () => {
    vi.stubEnv("PHOTO_LOGGING_ENABLED", "");
    const POST = await load();
    const r = await POST(req(JSON.stringify({ imageDataUrl: img, description: "rice" })));
    expect([200,202]).toContain(r.status); expect(m.createClient).not.toHaveBeenCalled(); expect(m.est).not.toHaveBeenCalled();
  });
  it("enabled, signed in, but no trusted client-IP header or secret: refused 503, model untouched", async () => {
    vi.stubEnv("PHOTO_LOGGING_ENABLED", "true"); vi.stubEnv("PHOTO_CLIENT_IP_HEADER", ""); vi.stubEnv("PHOTO_RATE_LIMIT_SECRET", "");
    m.createClient.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) } });
    const POST = await load();
    const r = await POST(req(JSON.stringify({ imageDataUrl: img })));
    expect(r.status).toBe(503); expect(m.est).not.toHaveBeenCalled();
  });
  it("auth lookup failure is treated as anonymous (401), not as allowed", async () => {
    vi.stubEnv("PHOTO_LOGGING_ENABLED", "true");
    m.createClient.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: null }, error: { name: "AuthApiError", status: 403, code: "bad_jwt", message: "bad jwt" } }) } });
    const POST = await load();
    expect((await POST(req(JSON.stringify({ imageDataUrl: img })))).status).toBe(401);
    expect(m.est).not.toHaveBeenCalled();
  });
});
