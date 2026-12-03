import { beforeEach, describe, expect, it, vi } from "vitest";
import { logCoachActionFailure } from "@/lib/coach/action-failure";
import { commitCoachTool, toolTransaction } from "@/lib/coach/tool-transaction";
import type { ToolRunResult } from "@/lib/coach/types";
import { makeCtx } from "./helpers";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), setHeader: vi.fn() }));

vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: mocks.rpc }) }));

const result: ToolRunResult = { persisted: true, modelResult: { name: "SECRET OATS" }, mutations: [] };

function commit() {
  const tx = toolTransaction("user-1", "conversation-1", "turn-key", 1, "log_water", { ml: 250 })!;
  return commitCoachTool(tx, "revision-1", "UTC", "trace-1", result, makeCtx().ctx);
}

beforeEach(() => {
  mocks.setHeader.mockReset();
  mocks.rpc.mockReset().mockReturnValue({ setHeader: mocks.setHeader });
});

describe("OPS-03.02 a failed commit_coach_tool keeps its SQLSTATE", () => {
  it("carries the database error code on the thrown error, and none of the database text", async () => {
    mocks.setHeader.mockResolvedValue({
      data: null,
      error: { code: "40001", message: "could not serialize access for SECRET OATS", details: "row 7" },
    });

    const error = await commit().then(() => null, (thrown: unknown) => thrown as Error & { code?: string });

    expect(mocks.rpc).toHaveBeenCalledWith("commit_coach_tool", expect.objectContaining({ p_owner: "user-1", p_tool: "log_water" }));
    expect(mocks.setHeader).toHaveBeenCalledWith("x-fuelwell-correlation-id", "trace-1");
    expect(error).toBeInstanceOf(Error);
    expect(error?.code).toBe("40001");
    expect(error?.message).toBe("Could not commit this action. Refresh Coach and try again.");

    // The cause the failure log records comes from that code.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    logCoachActionFailure({ traceId: "trace-1", attemptId: "attempt-1", tool: "log_water", error });
    expect(log).toHaveBeenCalledWith("coach action commit failed", {
      traceId: "trace-1", attemptId: "attempt-1", tool: "log_water", errorClass: "sqlstate_40001",
    });
    log.mockRestore();
  });

  it("returns the committed result when the database accepts it", async () => {
    mocks.setHeader.mockResolvedValue({ data: result, error: null });
    await expect(commit()).resolves.toEqual(result);
  });
});
