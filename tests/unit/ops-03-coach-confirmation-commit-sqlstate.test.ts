import { beforeEach, describe, expect, it, vi } from "vitest";
import { confirmationOutcome, logCoachActionFailure } from "@/lib/coach/action-failure";
import { commitCoachConfirmation, type VerifiedCoachAction } from "@/lib/coach/atomic-confirmation";
import { makeSnapshot } from "./helpers";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), setHeader: vi.fn() }));

vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: mocks.rpc }) }));

const action: VerifiedCoachAction = {
  userId: "user-1", conversationId: "conversation-1", toolName: "delete_meal", nonceHash: "nonce-hash",
  correlationId: "trace-1", expiresAt: Date.now() + 60_000, day: "2026-12-03", revision: "revision-1",
};

function commit(cancel = false) {
  const snapshot = makeSnapshot();
  return commitCoachConfirmation(action, cancel ? null : { kind: "remove_meal", mealId: "sample-lunch" }, snapshot, snapshot)
    .then(() => null, (thrown: unknown) => thrown as Error & { code?: string });
}

beforeEach(() => {
  mocks.setHeader.mockReset();
  mocks.rpc.mockReset().mockReturnValue({ setHeader: mocks.setHeader });
});

describe("OPS-03.02 a failed commit_coach_confirmation keeps its SQLSTATE", () => {
  it("carries the database error code on the thrown error, and none of the database text", async () => {
    mocks.setHeader.mockResolvedValue({
      data: null,
      error: { code: "40001", message: "could not serialize access for SECRET LUNCH", details: "row 7" },
    });

    const error = await commit();

    expect(mocks.rpc).toHaveBeenCalledWith("commit_coach_confirmation_in_zone", expect.objectContaining({ p_owner: "user-1", p_tool: "delete_meal" }));
    expect(mocks.setHeader).toHaveBeenCalledWith("x-fuelwell-correlation-id", "trace-1");
    expect(error?.code).toBe("40001");
    expect(error?.message).toBe("Could not commit this change. Refresh Coach and check the saved data.");
    expect(confirmationOutcome(error)).toBeNull();

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    logCoachActionFailure({ traceId: "trace-1", attemptId: "attempt-1", tool: "delete_meal", error });
    expect(log).toHaveBeenCalledWith("coach action commit failed", {
      traceId: "trace-1", attemptId: "attempt-1", tool: "delete_meal", errorClass: "sqlstate_40001",
    });
    log.mockRestore();
  });

  it.each([
    ["used", "used", "That confirmation was already used."],
    ["changed", "stale", "The action changed or expired. Request a fresh card."],
    ["unavailable", "stale", "The action changed or expired. Request a fresh card."],
  ])("names the expected outcome %s as %s, apart from a failure", async (returned, outcome, message) => {
    mocks.setHeader.mockResolvedValue({ data: returned, error: null });

    const error = await commit();

    expect(confirmationOutcome(error)).toBe(outcome);
    expect(error?.message).toBe(message);
    expect(error?.code).toBeUndefined();
  });

  it("resolves when the database saved the change or recorded the cancellation", async () => {
    mocks.setHeader.mockResolvedValue({ data: "saved", error: null });
    expect(await commit()).toBeNull();
    mocks.setHeader.mockResolvedValue({ data: "cancelled", error: null });
    expect(await commit(true)).toBeNull();
    // A cancel answered "saved" is neither outcome the caller asked for.
    mocks.setHeader.mockResolvedValue({ data: "saved", error: null });
    expect(confirmationOutcome(await commit(true))).toBe("stale");
  });
});
