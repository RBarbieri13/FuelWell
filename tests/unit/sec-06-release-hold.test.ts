import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderNotDispatched, meteredProviderCall } from "@/lib/coach/paid-usage";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc }) }));

const refused = (status: number) => Object.assign(new Error(`provider ${status}`), { status });

async function run(error: unknown, release?: unknown) {
  rpc.mockResolvedValueOnce({ data: "reserved" });
  if (release instanceof Error) rpc.mockRejectedValueOnce(release);
  else if (release) rpc.mockResolvedValueOnce(release);
  return meteredProviderCall("owner", "photo", "model", 500, 0, async () => { throw error; });
}

describe("SEC-06.02 releasing a hold only when no cost can have been incurred", () => {
  beforeEach(() => rpc.mockReset());

  it("releases the hold when the request was never dispatched", async () => {
    await expect(run(new ProviderNotDispatched("bad request body"), { data: true })).rejects.toThrow("bad request body");
    const id = rpc.mock.calls[0][1].p_id;
    expect(rpc).toHaveBeenNthCalledWith(2, "coach_release_usage", { p_id: id, p_user: "owner" });
  });

  it.each([400, 401, 402, 403, 404, 413, 422, 429])("releases the hold when the provider definitively refused with %i", async (status) => {
    await expect(run(refused(status), { data: true })).rejects.toThrow(`provider ${status}`);
    expect(rpc.mock.calls.map(call => call[0])).toEqual(["coach_reserve_usage", "coach_release_usage"]);
  });

  it.each([408, 409, 500, 502, 503, 504, 529])("keeps the hold on ambiguous status %i", async (status) => {
    await expect(run(refused(status))).rejects.toThrow(`provider ${status}`);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("keeps the hold on a timeout, network error or error without a status", async () => {
    await expect(run(Object.assign(new Error("timed out"), { name: "APIConnectionTimeoutError" }))).rejects.toThrow("timed out");
    await expect(run(new Error("socket hang up"))).rejects.toThrow("socket hang up");
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("keeps the hold when settlement fails after a provider response", async () => {
    rpc.mockResolvedValueOnce({ data: "reserved" }).mockResolvedValueOnce({ error: { message: "down" } });
    await expect(meteredProviderCall("owner", "photo", "m", 500, 0, async () => ({
      usage: { input_tokens: 1, output_tokens: 1 },
    }))).rejects.toMatchObject({ reason: "unavailable" });
    expect(rpc.mock.calls.map(call => call[0])).toEqual(["coach_reserve_usage", "coach_settle_usage"]);
  });

  it("a failed or throwing release never hides the original error", async () => {
    await expect(run(refused(403), { error: { message: "release down" }, data: null })).rejects.toThrow("provider 403");
    await expect(run(refused(401), new Error("network"))).rejects.toThrow("provider 401");
    await expect(run(refused(400), { data: false })).rejects.toThrow("provider 400");
  });
});
