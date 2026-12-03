import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const CONFIRMATION_WINDOW_MS = 10 * 60_000;
const DEV_FALLBACK_SECRET = randomBytes(32).toString("hex");

type ConfirmationPayload = {
  v: 3;
  sessionBinding: string;
  targetHash: string;
  sub: string;
  conv: string;
  tool: string;
  inputHash: string;
  exp: number;
  nonce: string;
  /** What the card is about beyond its tool and input, such as the photo a review card belongs to. */
  subject?: string;
};

function encodeBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function decodeBase64Url(input: string): string | null {
  try {
    return Buffer.from(input, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, sortKeys(item)])
  );
}

function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function conversationScope(conversationId?: string | null): string {
  return conversationId ?? "preview";
}

function hmacSignature(secret: string, payload: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

function safeBufferEqual(left: Buffer, right: Buffer): boolean {
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function resolveCoachConfirmationSecret(
  env: Record<string, string | undefined> = process.env
): string | null {
  return (
    env.COACH_CONFIRMATION_SECRET?.trim() ||
    env.AI_GATEWAY_API_KEY?.trim() ||
    env.ANTHROPIC_API_KEY?.trim() ||
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    (env.NODE_ENV === "production" ? null : DEV_FALLBACK_SECRET)
  );
}

export function hashCoachConfirmationInput(input: unknown): string {
  return createHmac("sha256", "fuelwell-coach-confirmation-input")
    .update(stableStringify(input))
    .digest("hex");
}

export function hashCoachConfirmationNonce(nonce: string): string {
  return createHmac("sha256", "fuelwell-coach-confirmation-nonce")
    .update(nonce)
    .digest("hex");
}

function sessionBinding(secret: string, sessionId: string): string {
  // The signed card can be stored by clients without disclosing the login's session ID.
  return createHmac("sha256", secret).update("coach-session:").update(sessionId).digest("base64url");
}

export function issueCoachConfirmationToken(params: {
  userId: string;
  sessionId: string | null;
  conversationId?: string | null;
  toolName: string;
  input: unknown;
  target: unknown;
  subject?: string;
  now?: number;
  env?: Record<string, string | undefined>;
}): string | null {
  const secret = resolveCoachConfirmationSecret(params.env);
  if (!secret || !params.sessionId?.trim()) return null;

  const payload: ConfirmationPayload = {
    v: 3,
    sessionBinding: sessionBinding(secret, params.sessionId),
    targetHash: hashCoachConfirmationInput(params.target),
    sub: params.userId,
    conv: conversationScope(params.conversationId),
    tool: params.toolName,
    inputHash: hashCoachConfirmationInput(params.input),
    exp: (params.now ?? Date.now()) + CONFIRMATION_WINDOW_MS,
    nonce: randomBytes(12).toString("base64url"),
    ...(params.subject ? { subject: params.subject } : {}),
  };
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const signature = hmacSignature(secret, encodedPayload).toString("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifyCoachConfirmationToken(params: {
  token?: string | null;
  cancel?: boolean;
  userId: string;
  sessionId: string | null;
  conversationId?: string | null;
  toolName: string;
  input: unknown;
  target: unknown;
  now?: number;
  env?: Record<string, string | undefined>;
}):
  | { ok: true; nonce: string; expiresAt: number; subject?: string }
  | { ok: false; reason: string } {
  if (!params.token) return { ok: false, reason: "missing_token" };
  if (!params.sessionId?.trim()) return { ok: false, reason: "missing_session" };

  const secret = resolveCoachConfirmationSecret(params.env);
  if (!secret) return { ok: false, reason: "missing_secret" };

  const [encodedPayload, encodedSignature] = params.token.split(".");
  if (!encodedPayload || !encodedSignature) {
    return { ok: false, reason: "malformed_token" };
  }

  const expectedSignature = hmacSignature(secret, encodedPayload);
  const actualSignature = Buffer.from(encodedSignature, "base64url");
  if (!safeBufferEqual(expectedSignature, actualSignature)) {
    return { ok: false, reason: "invalid_signature" };
  }

  const decoded = decodeBase64Url(encodedPayload);
  if (!decoded) return { ok: false, reason: "invalid_payload" };

  let payload: ConfirmationPayload;
  try {
    payload = JSON.parse(decoded) as ConfirmationPayload;
  } catch {
    return { ok: false, reason: "invalid_payload" };
  }

  if (payload?.v !== 3) return { ok: false, reason: "unsupported_version" };
  if (payload.exp <= (params.now ?? Date.now())) return { ok: false, reason: "expired_token" };
  if (payload.sub !== params.userId) return { ok: false, reason: "wrong_user" };
  if (payload.sessionBinding !== sessionBinding(secret, params.sessionId)) return { ok: false, reason: "wrong_session" };
  if (payload.conv !== conversationScope(params.conversationId)) {
    return { ok: false, reason: "wrong_conversation" };
  }
  if (payload.tool !== params.toolName) return { ok: false, reason: "wrong_tool" };
  if (!params.cancel && payload.targetHash !== hashCoachConfirmationInput(params.target)) {
    return { ok: false, reason: "changed_target" };
  }
  if (payload.inputHash !== hashCoachConfirmationInput(params.input)) {
    return { ok: false, reason: "wrong_input" };
  }

  if (typeof payload.nonce !== "string" || payload.nonce.length < 8) {
    return { ok: false, reason: "invalid_nonce" };
  }

  return {
    ok: true, nonce: payload.nonce, expiresAt: payload.exp,
    ...(typeof payload.subject === "string" ? { subject: payload.subject } : {}),
  };
}
