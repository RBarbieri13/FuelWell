import { beforeEach, describe, expect, it, vi } from "vitest";
import { MeteringError, meteredProviderCall, providerAttemptIds } from "@/lib/coach/paid-usage";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc }) }));

describe("paid provider attempts", () => {
  beforeEach(() => rpc.mockReset());

  it.each(["budget", "rate", "ineligible", "unavailable"])("never dispatches a denied %s request", async (reason) => {
    rpc.mockResolvedValue({ data: reason });
    const call = vi.fn();
    await expect(meteredProviderCall("A", "chat", "model", 50, 0, call)).rejects.toMatchObject({ reason });
    expect(call).not.toHaveBeenCalled();
  });

  it("fails closed when the reserve service returns an error", async () => {
    rpc.mockResolvedValue({ error: { message: "db error" }, data: null });
    const call = vi.fn();
    await expect(meteredProviderCall("A", "preflight", "model", 16, 0, call)).rejects.toThrow(MeteringError);
    expect(call).not.toHaveBeenCalled();
  });

  it("accounts for cached tokens and server tools under the same reservation", async () => {
    rpc.mockResolvedValueOnce({ data: "reserved" }).mockResolvedValueOnce({ data: 3 });
    const call = vi.fn(async () => ({ usage: {
      input_tokens: 5, cache_read_input_tokens: 10, cache_creation_input_tokens: 15,
      output_tokens: 6, server_tool_use: { web_search_requests: 2 },
    }}));
    const result = await meteredProviderCall("A", "chat", "model", 50, 3, call);
    const id = rpc.mock.calls[0][1].p_id;
    expect(call).toHaveBeenCalledWith({ headers: { "X-Client-Request-Id": id } });
    expect(rpc).toHaveBeenNthCalledWith(2, "coach_settle_usage", { p_id: id, p_user: "A", p_input: 30, p_output: 6, p_search: 2 });
    expect(result.costUsdCents).toBe(3);
  });

  it("reuses the original reservation on HTTP retry and does not redispatch a duplicate", async () => {
    const key = crypto.randomUUID();
    const attempts = providerAttemptIds("owner", "chat", key);
    const first = attempts();
    expect(attempts()).not.toBe(first);
    expect(providerAttemptIds("owner", "chat", key)()).toBe(first);
    expect(providerAttemptIds("other", "chat", key)()).not.toBe(first);
    rpc.mockResolvedValueOnce({ error: { code: "23505" } });
    const call = vi.fn();
    await expect(meteredProviderCall("owner", "chat", "model", 50, 0, call, first)).rejects.toMatchObject({ reason: "duplicate" });
    expect(call).not.toHaveBeenCalled();
  });

  it("preserves the hold on ambiguous provider errors and refuses further output on settlement failure", async () => {
    rpc.mockResolvedValueOnce({ data: "reserved" });
    await expect(meteredProviderCall("A", "photo", "model", 500, 0, async () => { throw Error("timeout"); })).rejects.toThrow("timeout");
    expect(rpc).toHaveBeenCalledTimes(1);
    rpc.mockResolvedValueOnce({ data: "reserved" }).mockResolvedValueOnce({ error: { message: "unavailable" } });
    await expect(meteredProviderCall("A", "photo", "model", 500, 0, async () => ({
      usage: { input_tokens: 3, output_tokens: 4 },
    }))).rejects.toThrow(MeteringError);
    expect(rpc).toHaveBeenCalledTimes(3);
  });
});
