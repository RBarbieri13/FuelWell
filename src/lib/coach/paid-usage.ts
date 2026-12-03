import Anthropic from "@anthropic-ai/sdk";
import { actionId } from "./action-id";
import { BUDGET_EXCEEDED_MESSAGE, HARD_CAP_USD } from "./cost";
import { createCoachServiceClient } from "./service-client";

export class MeteringError extends Error {
  constructor(readonly reason: "budget" | "rate" | "ineligible" | "unavailable" | "duplicate") {
    super({
      duplicate: "This request already reached the provider. Check your saved history before starting a new request.",
      budget: BUDGET_EXCEEDED_MESSAGE,
      rate: "Too many Coach requests. Try again in a minute.",
      ineligible: "This account does not have access to paid Coach features.",
      unavailable: "Coach usage accounting is temporarily unavailable.",
    }[reason]);
  }
  get status() {
    if (this.reason === "duplicate") return 409;
    return this.reason === "ineligible" ? 403 : this.reason === "unavailable" ? 503 : 429;
  }
}

// A hold is released only on HTTP 401 or 402 for the request itself: the credential or the
// billing account was refused before any model ran. The AI Gateway fails over between upstream
// providers inside one request, so every other 4xx can follow billable upstream work.
// The SDK sets APIError.status from the HTTP response status alone. An error event inside a
// 200 stream arrives as APIError(undefined, body), so a status carried in a body never counts,
// and with one request per call and maxRetries 0 a status error cannot follow streamed output.
// A member cannot cause 401 or 402. Every refusal a member can cause (400, 413, 422, 429)
// keeps its hold, so it still counts toward the per-minute limit and still blocks a replay
// of the same idempotency key.
function refusedBeforeBilling(error: unknown) {
  try {
    return error instanceof Anthropic.APIError && (error.status === 401 || error.status === 402);
  } catch {
    return false; // An error that cannot be inspected keeps the hold.
  }
}

type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  server_tool_use?: { web_search_requests: number } | null;
};

/** Stable per-dispatch IDs let a retried HTTP request find the original hold. */
export function providerAttemptIds(owner: string, operation: string, requestKey: string | null) {
  const key = requestKey && /^[0-9a-f-]{36}$/i.test(requestKey) ? requestKey : crypto.randomUUID();
  let sequence = 0;
  return () => actionId(owner, operation, key, sequence++);
}

export async function meteredProviderCall<T extends { usage: TokenUsage }>(
  userId: string,
  operation: "chat" | "photo" | "preflight",
  model: string,
  maxOutput: number,
  maxSearches: number,
  call: (requestOptions: { headers: Record<string, string> }) => Promise<T>,
  attemptId: string = crypto.randomUUID(),
) {
  const memberCap = Math.floor(HARD_CAP_USD * 100);
  if (!userId || !Number.isSafeInteger(memberCap) || memberCap <= 0 || memberCap > 2147483647) {
    throw new MeteringError("unavailable");
  }
  const id = attemptId;
  const client = (() => {
    try { return createCoachServiceClient(); } catch { throw new MeteringError("unavailable"); }
  })();
  const reserve = await client.rpc("coach_reserve_usage", {
    p_id: id, p_user: userId, p_operation: operation, p_model: model,
    p_output_limit: maxOutput, p_search_limit: maxSearches, p_member_cap: memberCap,
  }).then(result => result, () => { throw new MeteringError("unavailable"); });
  if (reserve.error || reserve.data !== "reserved") {
    if (reserve.error?.code === "23505") throw new MeteringError("duplicate");
    const reason = reserve.error ? "unavailable" : reserve.data;
    throw new MeteringError(reason === "budget" || reason === "ineligible" || reason === "rate" ? reason : "unavailable");
  }

  // Once dispatched, an ambiguous failure or disconnect leaves the full durable hold in place.
  // Settlement uses the tariff captured by the reservation, even if prices change.
  let message: T;
  try {
    message = await call({ headers: { "X-Client-Request-Id": id } });
  } catch (error) {
    if (refusedBeforeBilling(error)) {
      // Best effort: a failed release only keeps the hold, and the caller still sees the original error.
      // A failed release is otherwise invisible: the hold just stays for 24 hours.
      const status = (error as InstanceType<typeof Anthropic.APIError>).status;
      const logFailedRelease = () => console.warn("coach usage release failed", { attemptId: id, operation, status });
      try {
        const released = await client.rpc("coach_release_usage", { p_id: id, p_user: userId });
        if (released.error || released.data !== true) logFailedRelease();
      } catch {
        logFailedRelease(); // The hold stays in place.
      }
    }
    throw error;
  }
  const usage = message.usage;
  const counts = [usage?.input_tokens, usage?.output_tokens, usage?.cache_creation_input_tokens ?? 0,
    usage?.cache_read_input_tokens ?? 0, usage?.server_tool_use?.web_search_requests ?? 0];
  if (!counts.every(value => Number.isSafeInteger(value) && value >= 0)) throw new MeteringError("unavailable");
  const [input, output, cacheWrite, cacheRead, searches] = counts;
  const inputTokens = input + cacheWrite + cacheRead;
  const settle = await client.rpc("coach_settle_usage", {
    p_id: id, p_user: userId, p_input: inputTokens, p_output: output, p_search: searches,
  }).then(result => result, () => { throw new MeteringError("unavailable"); });
  if (settle.error || !Number.isSafeInteger(settle.data) || settle.data < 0) throw new MeteringError("unavailable");
  return { message, inputTokens, outputTokens: output, costUsdCents: settle.data as number };
}
