import { describe, expect, it } from "vitest";
import { issueCoachConfirmationToken, verifyCoachConfirmationToken } from "@/lib/coach/confirmation";
const env = { COACH_CONFIRMATION_SECRET: "probe-key" };
const base = { userId: "a", sessionId: "s1", conversationId: "c", toolName: "delete_meal", input: { mealId: "m" }, target: { s: 1 }, env, now: 1000 };
describe("token", () => {
  const token = issueCoachConfirmationToken(base)!;
  it("missing", () => expect(verifyCoachConfirmationToken({ ...base, token: undefined })).toEqual({ ok: false, reason: "missing_token" }));
  it("empty/garbage", () => { expect(verifyCoachConfirmationToken({ ...base, token: "x" }).ok).toBe(false); expect(verifyCoachConfirmationToken({ ...base, token: "a.b" }).ok).toBe(false); });
  it("altered payload", () => {
    const [p, s] = token.split(".");
    const payload = JSON.parse(Buffer.from(p, "base64url").toString()); payload.sub = "b";
    const forged = Buffer.from(JSON.stringify(payload)).toString("base64url") + "." + s;
    expect(verifyCoachConfirmationToken({ ...base, userId: "b", token: forged })).toEqual({ ok: false, reason: "invalid_signature" });
  });
  it("altered signature", () => {
    const [p] = token.split(".");
    expect(verifyCoachConfirmationToken({ ...base, token: p + "." + "AAAA" })).toEqual({ ok: false, reason: "invalid_signature" });
  });
  it("different secret", () => expect(verifyCoachConfirmationToken({ ...base, token, env: { COACH_CONFIRMATION_SECRET: "other" } })).toEqual({ ok: false, reason: "invalid_signature" }));
  it("no secret in production fails closed", () => expect(issueCoachConfirmationToken({ ...base, env: { NODE_ENV: "production" } })).toBeNull());
  it("good", () => expect(verifyCoachConfirmationToken({ ...base, token, now: 2000 }).ok).toBe(true));
});
