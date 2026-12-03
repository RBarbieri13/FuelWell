import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), create: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: m.rpc }) }));
vi.mock("@/lib/coach/provider-client", () => ({
  createCoachProviderClient: () => ({ messages: { create: m.create } }),
  providerModelId: () => "m", resolveCoachProviderConfig: () => ({ provider: "vercel_ai_gateway", credential: "k" }),
}));
import { getLiveLaunchPreflight } from "@/lib/live-launch-preflight";
const env = { NEXT_PUBLIC_SUPABASE_URL: "https://s.test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "k" };
const fetcher = () => vi.fn().mockResolvedValue(new Response("[]", { status: 200 }));
beforeEach(() => { m.rpc.mockReset(); m.create.mockReset(); });
describe("defaultProviderProbe is metered", () => {
  for (const denial of [{ data: "rate" }, { data: "budget" }, { data: "ineligible" }, { error: { message: "x" }, data: null }]) {
    it(`no inference when reserve says ${JSON.stringify(denial)}`, async () => {
      m.rpc.mockResolvedValue(denial);
      const r = await getLiveLaunchPreflight({ env, fetcher: fetcher(), billingUserId: "op" });
      expect(m.create).not.toHaveBeenCalled(); expect(r.liveReady).toBe(false);
    });
  }
  it("no billing identity: no rpc, no inference", async () => {
    const r = await getLiveLaunchPreflight({ env, fetcher: fetcher() });
    expect(m.rpc).not.toHaveBeenCalled(); expect(m.create).not.toHaveBeenCalled(); expect(r.liveReady).toBe(false);
  });
  it("reserved: one preflight reservation, one create with 16 tokens and timeout, one settle", async () => {
    m.rpc.mockResolvedValueOnce({ data: "reserved" }).mockResolvedValueOnce({ data: 1 });
    m.create.mockResolvedValue({ usage: { input_tokens: 3, output_tokens: 1 } });
    const r = await getLiveLaunchPreflight({ env, fetcher: fetcher(), billingUserId: "op" });
    expect(r.liveReady).toBe(true);
    expect(m.rpc.mock.calls[0][0]).toBe("coach_reserve_usage"); expect(m.rpc.mock.calls[0][1]).toMatchObject({ p_operation: "preflight", p_output_limit: 16, p_user: "op" });
    expect(m.create).toHaveBeenCalledTimes(1); expect(m.create.mock.calls[0][0].max_tokens).toBe(16); expect(m.create.mock.calls[0][1].timeout).toBe(15000);
    expect(m.rpc.mock.calls[1][0]).toBe("coach_settle_usage");
  });
  it("db prerequisites failing skips provider probe entirely", async () => {
    const f = vi.fn().mockResolvedValue(new Response("x", { status: 500 }));
    await getLiveLaunchPreflight({ env, fetcher: f, billingUserId: "op" });
    expect(m.rpc).not.toHaveBeenCalled(); expect(m.create).not.toHaveBeenCalled();
  });
});
