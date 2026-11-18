import { describe, expect, it } from "vitest";
import { issueCoachConfirmationToken, verifyCoachConfirmationToken } from "@/lib/coach/confirmation";

describe("Coach approval scope", () => {
  const proposal = {
    userId: "alice", conversationId: "conversation", toolName: "edit_meal",
    input: { meal_id: "lunch", patch: { name: "Updated lunch" } },
    target: { date: "2026-11-18", state: { id: "lunch", name: "Lunch" } },
    env: { COACH_CONFIRMATION_SECRET: "local-test-signing-key" },
    now: 1000,
  };
  const token = issueCoachConfirmationToken(proposal);

  it("accepts the unchanged request inside the approval window", () => {
    expect(verifyCoachConfirmationToken({ ...proposal, token, now: 2000 })).toMatchObject({ ok: true });
  });

  it.each([
    [{ userId: "another-owner" }, "wrong_user"],
    [{ conversationId: "another-conversation" }, "wrong_conversation"],
    [{ toolName: "delete_meal" }, "wrong_tool"],
    [{ input: {} }, "wrong_input"],
    [{ target: {} }, "changed_target"],
    [{ now: 601000 }, "expired_token"],
  ] as const)("requires a fresh approval when its scope changes", (change, reason) => {
    expect(verifyCoachConfirmationToken({ ...proposal, token, ...change })).toEqual({ ok: false, reason });
  });
});
