import { createHash } from "node:crypto";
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
  return () => {
    const bytes = createHash("sha256").update(JSON.stringify([owner, operation, key, sequence++])).digest();
    bytes[6] = (bytes[6] & 15) | 0x80;
    bytes[8] = (bytes[8] & 63) | 0x80;
    const hex = bytes.toString("hex");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join("-");
  };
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

  // Once dispatched, failure or disconnect leaves the full durable hold in place.
  // Settlement uses the tariff captured by the reservation, even if prices change.
  const message = await call({ headers: { "X-Client-Request-Id": id } });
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
