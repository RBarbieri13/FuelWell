import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { makeCtx } from "./helpers";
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


it("offers a saved undo on a fresh worker and returns the server-held display inverse", async () => {
  const { ctx } = makeCtx();
  const original = ctx.snapshot.meals[0];
  ctx.savedUndo = { id: "receipt", label: "deleting lunch", inverse: { kind: "add_meal", meal: original } };
  const undo = getTool("undo_last_action")!;
  expect(undo.confirmationTarget?.({}, ctx)).toEqual({ state: "receipt", label: "Undo deleting lunch?" });
  const result = await undo.run({}, ctx);
  expect(result.mutations).toEqual([ctx.savedUndo.inverse]);
});
