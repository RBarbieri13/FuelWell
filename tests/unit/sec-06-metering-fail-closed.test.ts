import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ rpc: vi.fn(), create: vi.fn(), latest: vi.fn(), createClient: vi.fn(), est: vi.fn(), update: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: m.rpc, from: () => m.from() }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: m.createClient }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("metering fail closed (SEC-06.01/04)", () => {
  it("rejected reserve, throwing client, bad cap and rejected settle never allow unmetered inference", async () => {
    vi.resetModules();
    const { meteredProviderCall, MeteringError } = await import("@/lib/coach/paid-usage");
    const call = vi.fn();
    m.rpc.mockRejectedValueOnce(new Error("network"));
    await expect(meteredProviderCall("u", "chat", "x", 10, 0, call)).rejects.toMatchObject({ reason: "unavailable" });
    m.rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(meteredProviderCall("u", "chat", "x", 10, 0, call)).rejects.toBeInstanceOf(MeteringError);
    m.rpc.mockResolvedValueOnce({ data: "weird", error: null });
    await expect(meteredProviderCall("u", "chat", "x", 10, 0, call)).rejects.toMatchObject({ reason: "unavailable" });
    await expect(meteredProviderCall("", "chat", "x", 10, 0, call)).rejects.toMatchObject({ reason: "unavailable" });
    expect(call).not.toHaveBeenCalled();
    // settle rejection after dispatch -> error, no usage returned
    m.rpc.mockResolvedValueOnce({ data: "reserved" }).mockRejectedValueOnce(new Error("down"));
    await expect(meteredProviderCall("u", "chat", "x", 10, 0, async () => ({ usage: { input_tokens: 1, output_tokens: 1 } }))).rejects.toMatchObject({ reason: "unavailable" });
    // negative/NaN usage from provider refused
    m.rpc.mockResolvedValueOnce({ data: "reserved" });
    await expect(meteredProviderCall("u", "chat", "x", 10, 0, async () => ({ usage: { input_tokens: -1, output_tokens: 1 } }))).rejects.toMatchObject({ reason: "unavailable" });
  });
  it("unusable hard cap env refuses before any RPC", async () => {
    vi.resetModules(); m.rpc.mockReset();
    vi.stubEnv("ANTHROPIC_HARD_KILL_USD", "abc");
    const { meteredProviderCall } = await import("@/lib/coach/paid-usage");
    const call = vi.fn();
    await expect(meteredProviderCall("u", "chat", "x", 10, 0, call)).rejects.toMatchObject({ reason: "unavailable" });
    expect(m.rpc).not.toHaveBeenCalled(); expect(call).not.toHaveBeenCalled();
  });
  it("photo helper stops at first metering refusal; does not try fallback models", async () => {
    vi.resetModules(); m.rpc.mockReset(); m.create.mockReset();
    vi.stubEnv("PHOTO_LOGGING_ENABLED", "true");
    vi.doMock("@/lib/coach/provider-client", () => ({
      createCoachProviderClient: () => ({ messages: { create: m.create } }),
      providerModelCandidates: () => ["a", "b", "c"],
      resolveCoachProviderConfig: () => ({ provider: "vercel_ai_gateway", credential: "k" }),
    }));
    m.rpc.mockResolvedValue({ error: { message: "db down" }, data: null });
    const { estimateFromImage } = await import("@/lib/food/photo-estimate");
    await expect(estimateFromImage({ dataUrl: "data:image/png;base64,aaaa" }, "u")).rejects.toMatchObject({ reason: "unavailable" });
    expect(m.rpc).toHaveBeenCalledTimes(1); expect(m.create).not.toHaveBeenCalled();
  });
});

