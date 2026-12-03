import { describe, expect, it, vi } from "vitest";
import { commitCoachTool, toolTransaction } from "@/lib/coach/tool-transaction";
import { makeCtx } from "./helpers";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc }) }));

describe("Coach mutation persistence", () => {
  it("reuses the action key across workers and preserves the original grocery inverse", async () => {
    const { ctx } = makeCtx();
    const input = { name: "Bananas" };
    const tx = toolTransaction("owner", "conversation", "turn", 1, "add_grocery_item", input)!;
    expect(toolTransaction("owner", "conversation", "turn", 1, "add_grocery_item", input)).toEqual(tx);
    const items = [{ id: "a", checked: false, name: "Bananas", quantity: "5 items" }];
    const result = { persisted: true, modelResult: {}, mutations: [{ kind: "set_grocery" as const, items }] };
    ctx.pendingUndo = { label: "Added bananas", inverse: [{ kind: "set_grocery", items: [] }], at: 1 };
    rpc.mockReturnValueOnce({ setHeader: vi.fn().mockResolvedValue({ data: result, error: null }) });
    await expect(commitCoachTool(tx, "revision", "America/Chicago", "trace", result, ctx)).resolves.toEqual(result);
    expect(rpc).toHaveBeenCalledWith("commit_coach_tool", expect.objectContaining({
      p_request: tx.request, p_revision: "revision", p_zone: "America/Chicago", p_undo: ctx.pendingUndo,
      p_grocery: [expect.objectContaining({ name: "Bananas", quantity: 5, unit: "items" })],
    }));
  });

  it("rejects the action when its required transaction fails", async () => {
    const tx = toolTransaction("owner", "conversation", "turn", 1, "log_workout", {})!;
    rpc.mockReturnValueOnce({ setHeader: vi.fn().mockResolvedValue({ error: { message: "database offline" } }) });
    await expect(commitCoachTool(tx, "revision", "UTC", "trace", { persisted: true, modelResult: {} }, makeCtx().ctx))
      .rejects.toThrow("Could not commit");
  });
});
