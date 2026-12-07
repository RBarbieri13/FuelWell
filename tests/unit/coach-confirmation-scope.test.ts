import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { makeCtx } from "./helpers";
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { issueCoachConfirmationToken, verifyCoachConfirmationToken } from "@/lib/coach/confirmation";

describe("Coach approval scope", () => {
  const proposal = {
    userId: "alice", sessionId: "login-session-1", conversationId: "conversation", toolName: "edit_meal",
    input: { meal_id: "lunch", patch: { name: "Updated lunch" } },
    target: { date: "2026-11-18", state: { id: "lunch", name: "Lunch" } },
    env: { COACH_CONFIRMATION_SECRET: "local-test-signing-key" },
    now: 1000,
  };
  const token = issueCoachConfirmationToken(proposal);

  it("accepts the unchanged request inside the approval window", () => {
    expect(verifyCoachConfirmationToken({ ...proposal, token, now: 2000 })).toMatchObject({ ok: true });
  });

  it("requires a verified session to issue a card and rejects signed cards from older versions", () => {
    expect(issueCoachConfirmationToken({ ...proposal, sessionId: null })).toBeNull();
    const previousPayload = JSON.parse(Buffer.from(token!.split(".")[0], "base64url").toString());
    previousPayload.v = 2;
    delete previousPayload.sessionBinding;
    const encoded = Buffer.from(JSON.stringify(previousPayload)).toString("base64url");
    const signature = createHmac("sha256", proposal.env.COACH_CONFIRMATION_SECRET).update(encoded).digest("base64url");
    expect(verifyCoachConfirmationToken({ ...proposal, token: encoded + "." + signature })).toEqual({
      ok: false, reason: "unsupported_version",
    });
  });

  it.each([
    [{ userId: "another-owner" }, "wrong_user"],
    [{ sessionId: "new-login-session" }, "wrong_session"],
    [{ sessionId: null }, "missing_session"],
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

describe("COA-06 card Undo names its own change", () => {
  it("offers the saved undo only for the card whose change it reverses", async () => {
    const { ctx } = makeCtx();
    ctx.savedUndo = { id: "receipt", label: "logging lunch", inverse: { kind: "remove_meal", mealId: "meal-new" } };
    const undo = getTool("undo_last_action")!;
    const own = { target: { kind: "remove_meal", id: "meal-new" } };
    expect(undo.confirmationTarget?.(own, ctx)).toEqual({ state: "receipt", label: "Undo logging lunch?" });
    const result = await undo.run(own, ctx);
    expect(result.mutations).toEqual([ctx.savedUndo.inverse]);
  });

  it.each([
    [{ kind: "remove_meal", id: "meal-old" }],
    [{ kind: "remove_workout", id: "meal-new" }],
  ])("refuses a card whose change is not the latest one", async (target) => {
    const { ctx } = makeCtx();
    ctx.savedUndo = { id: "receipt", label: "logging lunch", inverse: { kind: "remove_meal", mealId: "meal-new" } };
    const undo = getTool("undo_last_action")!;
    expect(undo.confirmationTarget?.({ target }, ctx)).toEqual({ refusal: expect.stringMatching(/no longer the latest/) });
    const result = await undo.run({ target }, ctx);
    expect(result.mutations ?? []).toEqual([]);
    expect(result.modelResult).toMatchObject({ undone: false });
  });

  it("refuses a card when there is no saved undo at all", () => {
    const { ctx } = makeCtx();
    const undo = getTool("undo_last_action")!;
    expect(undo.confirmationTarget?.({ target: { kind: "remove_meal", id: "meal-new" } }, ctx)).toEqual({ refusal: expect.stringMatching(/no longer the latest/) });
  });
});
