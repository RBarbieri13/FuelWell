import Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { meteredProviderCall } from "@/lib/coach/paid-usage";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc }) }));

// A real SDK client over a fake fetch: errors are built by the SDK itself and nothing leaves the process.
const sdk = (respond: () => Response | Promise<Response>) =>
  new Anthropic({ apiKey: "not-a-key", maxRetries: 0, fetch: async () => respond() });

const refusal = (status: number, body: object = { type: "error", error: { type: "api_error", message: `refused ${status}` } }) =>
  () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "request-id": "req_test" } });

const request = { model: "model", max_tokens: 16, messages: [{ role: "user" as const, content: "hi" }] };

const sse = (events: Array<[string, object]>) => () => new Response(
  events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(""),
  { status: 200, headers: { "content-type": "text/event-stream" } },
);

const streamedTextThenError = (errorBody: object) => sse([
  ["message_start", { type: "message_start", message: {
    id: "msg_1", type: "message", role: "assistant", model: "model", content: [],
    stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 0 },
  } }],
  ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
  ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Here is a billed partial answer" } }],
  ["error", errorBody],
]);

/** Runs one metered call that fails, and returns what was thrown and which RPCs ran. */
async function fail(call: (options: { headers: Record<string, string> }) => Promise<Anthropic.Message>, release?: () => unknown, user = "owner") {
  rpc.mockReset();
  rpc.mockResolvedValueOnce({ data: "reserved" });
  if (release) rpc.mockImplementationOnce(release);
  const error: unknown = await meteredProviderCall(user, "photo", "model", 500, 0, call).then(
    () => { throw new Error("the call was expected to fail"); },
    (thrown: unknown) => thrown,
  );
  return { error, calls: rpc.mock.calls.map(call => call[0] as string), reserve: rpc.mock.calls[0][1] as { p_id: string }, release: rpc.mock.calls[1]?.[1] };
}

const create = (respond: () => Response | Promise<Response>) =>
  (options: { headers: Record<string, string> }) => sdk(respond).messages.create(request, options);

const rejectWith = (error: unknown) => async (): Promise<Anthropic.Message> => { throw error; };

describe("SEC-06.02 releasing a hold only when no cost can have been incurred", () => {
  beforeEach(() => rpc.mockReset());

  it.each([401, 402])("releases the hold when the request itself was refused with HTTP %i before any event", async (status) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await fail(create(refusal(status)), async () => ({ data: true }));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    expect(result.error).toBeInstanceOf(Anthropic.APIError);
    expect((result.error as InstanceType<typeof Anthropic.APIError>).status).toBe(status);
    expect(result.calls).toEqual(["coach_reserve_usage", "coach_release_usage"]);
    expect(result.release).toEqual({ p_id: result.reserve.p_id, p_user: "owner" });
  });

  it("releases on HTTP 401 through the streaming path the Coach turn uses", async () => {
    const produced: string[] = [];
    const result = await fail(async (options) => {
      const stream = sdk(refusal(401)).messages.stream(request, options);
      stream.on("text", delta => produced.push(delta));
      return await stream.finalMessage();
    }, async () => ({ data: true }));
    expect((result.error as InstanceType<typeof Anthropic.APIError>).status).toBe(401);
    expect(produced).toEqual([]);
    expect(result.calls).toEqual(["coach_reserve_usage", "coach_release_usage"]);
  });

  it.each([400, 403, 404, 408, 409, 413, 422, 429, 500, 529])("keeps the hold on HTTP %i", async (status) => {
    const result = await fail(create(refusal(status)));
    expect((result.error as InstanceType<typeof Anthropic.APIError>).status).toBe(status);
    expect(result.calls).toEqual(["coach_reserve_usage"]);
  });

  // 401 and 402 are credential and billing faults on the operator side. Everything a member can
  // provoke keeps its hold, so it still counts toward the per-minute limit and blocks a replay.
  it.each([
    [400, "invalid_request_error", "prompt is too long"],
    [400, "invalid_request_error", "messages: malformed content block"],
    [413, "request_too_large", "Request exceeds the maximum allowed number of bytes."],
    [422, "invalid_request_error", "unprocessable"],
    [429, "rate_limit_error", "rate limited"],
  ])("keeps the hold on a refusal a member can cause (%i %s)", async (status, type, message) => {
    const result = await fail(create(refusal(status, { type: "error", error: { type, message } })));
    expect((result.error as InstanceType<typeof Anthropic.APIError>).status).toBe(status);
    expect(result.calls).toEqual(["coach_reserve_usage"]);
  });

  it.each([
    { type: "error", status: 401, statusCode: 401, error: { type: "authentication_error", message: "late", status: 401 } },
    { type: "error", status: 402, error: { type: "billing_error", message: "late" } },
    { type: "error", statusCode: 429, error: { type: "rate_limit_error", message: "late" } },
    { type: "error", error: { type: "overloaded_error", message: "late" } },
  ])("keeps the hold on any error after the first stream event, whatever status its body carries", async (body) => {
    const produced: string[] = [];
    const result = await fail(async (options) => {
      const stream = sdk(streamedTextThenError(body)).messages.stream(request, options);
      stream.on("text", delta => produced.push(delta));
      return await stream.finalMessage();
    });
    expect(produced.join("")).toBe("Here is a billed partial answer");
    expect(result.error).toBeInstanceOf(Anthropic.APIError);
    expect((result.error as InstanceType<typeof Anthropic.APIError>).status).toBeUndefined();
    expect(result.calls).toEqual(["coach_reserve_usage"]);
  });

  it.each([
    ["an SDK error whose status is only in its body", new Anthropic.APIError(undefined, { status: 401, statusCode: 401, error: { status: 401 } }, undefined, new Headers())],
    ["a plain Error with a status property", Object.assign(new Error("provider 401"), { status: 401 })],
    ["a plain Error with a statusCode property", Object.assign(new Error("provider 402"), { statusCode: 402 })],
    ["a plain object", { status: 401, error: { status: 401 } }],
    ["an Error only named like the SDK class", Object.assign(new Error("401 unauthorized"), { name: "AuthenticationError", status: 401 })],
  ])("keeps the hold on %s", async (_label, error) => {
    const result = await fail(rejectWith(error));
    expect(result.error).toBe(error);
    expect(result.calls).toEqual(["coach_reserve_usage"]);
  });

  it("keeps the hold on a timeout, an abort, a network error and an error without a status", async () => {
    const network = await fail(create(() => { throw new TypeError("fetch failed"); }));
    expect(network.error).toBeInstanceOf(Anthropic.APIConnectionError);
    expect(network.calls).toEqual(["coach_reserve_usage"]);
    for (const error of [new Anthropic.APIConnectionTimeoutError(), new Anthropic.APIUserAbortError(), new Error("socket hang up")]) {
      expect((await fail(rejectWith(error))).calls).toEqual(["coach_reserve_usage"]);
    }
  });

  it("keeps the hold when the error cannot be classified at all", async () => {
    const hostile = new Proxy({}, { getPrototypeOf() { throw new Error("no prototype"); } });
    const result = await fail(rejectWith(hostile));
    expect(result.error === hostile).toBe(true);
    expect(result.calls).toEqual(["coach_reserve_usage"]);
  });

  it("keeps the hold when settlement fails after a provider response", async () => {
    rpc.mockResolvedValueOnce({ data: "reserved" }).mockResolvedValueOnce({ error: { message: "down" } });
    await expect(meteredProviderCall("owner", "photo", "m", 500, 0, async () => ({
      usage: { input_tokens: 1, output_tokens: 1 },
    }))).rejects.toMatchObject({ reason: "unavailable" });
    expect(rpc.mock.calls.map(call => call[0])).toEqual(["coach_reserve_usage", "coach_settle_usage"]);
  });

  it.each([
    ["returns an error", async () => ({ error: { message: "release down" }, data: null })],
    ["returns false", async () => ({ data: false })],
    ["rejects", async () => { throw new Error("network"); }],
    ["throws before returning a promise", () => { throw new Error("client broke"); }],
  ])("a release that %s never hides the original provider error", async (_label, release) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await fail(create(refusal(401)), release);
    expect((result.error as InstanceType<typeof Anthropic.APIError>).status).toBe(401);
    expect(result.calls).toEqual(["coach_reserve_usage", "coach_release_usage"]);
    // One sanitized line: the attempt, the operation and the status that asked for the release.
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith("coach usage release failed", { attemptId: result.reserve.p_id, operation: "photo", status: 401 });
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/owner|release down|network|client broke|refused|not-a-key/);
    warn.mockRestore();
  });

  it("releases for the authenticated user it was called with, never an id carried by the error", async () => {
    const body = { type: "error", p_user: "attacker", user_id: "attacker", p_id: "attacker-hold", error: { type: "authentication_error", message: "x", p_user: "attacker" } };
    const result = await fail(create(() => new Response(JSON.stringify(body), {
      status: 401, headers: { "content-type": "application/json", "x-user-id": "attacker", "x-client-request-id": "attacker-hold" },
    })), async () => ({ data: true }), "member-a");
    expect(result.reserve).toMatchObject({ p_user: "member-a" });
    expect(result.release).toEqual({ p_id: result.reserve.p_id, p_user: "member-a" });
  });
});
