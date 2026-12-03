import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadGroceryList, replaceGroceryList } from "@/lib/grocery-repository";
import type { RichGroceryItem } from "@/lib/use-grocery-list";

type ResponseValue = { data: unknown; error: { message: string } | null };
type Call = { table: string; method: string; args: unknown[] };

function makeSupabase(responses: Record<string, ResponseValue[]>, calls: Call[]) {
  function chain(table: string) {
    let operation = "select";
    const result = () => {
      const queue = responses[`${table}.${operation}`] ?? [];
      return queue.shift() ?? { data: null, error: null };
    };
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "order", "upsert", "delete", "in"]) {
      builder[method] = (...args: unknown[]) => {
        if (["upsert", "delete"].includes(method)) operation = method;
        calls.push({ table, method, args });
        return builder;
      };
    }
    builder.single = () => Promise.resolve(result());
    builder.maybeSingle = () => Promise.resolve(result());
    builder.then = (resolve: (value: ResponseValue) => unknown) => Promise.resolve(result()).then(resolve);
    return builder;
  }
  return { from: (table: string) => chain(table) } as unknown as SupabaseClient;
}

const item: RichGroceryItem = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "five bananas",
  amount: "5",
  quantity: "5",
  category: "Produce",
  source: "Coach",
  checked: false,
  servingSize: "1 medium",
  classification: "produce + micronutrients",
  vitaminBenefit: "potassium",
};

const itemRow = {
  id: item.id,
  name: "Bananas",
  quantity: 5,
  unit: "item",
  quantity_text: "5",
  category: "Produce",
  checked: false,
  position: 0,
  notes: JSON.stringify({
    source: "Coach",
    servingSize: "1 medium",
    classification: "produce + micronutrients",
    vitaminBenefit: "potassium",
  }),
};

describe("grocery repository", () => {
  it("loads only the requested user's dated list and canonicalizes stored rows", async () => {
    const calls: Call[] = [];
    const supabase = makeSupabase({
      "grocery_lists.select": [{ data: { id: "list-a" }, error: null }],
      "grocery_items.select": [{ data: [itemRow], error: null }],
    }, calls);

    await expect(loadGroceryList(supabase, "user-a", "2026-07-12")).resolves.toEqual([
      expect.objectContaining({ name: "Bananas", amount: "5", quantity: "5", source: "Coach" }),
    ]);
    expect(calls).toEqual(expect.arrayContaining([
      { table: "grocery_lists", method: "eq", args: ["user_id", "user-a"] },
      { table: "grocery_lists", method: "eq", args: ["list_date", "2026-07-12"] },
      { table: "grocery_items", method: "eq", args: ["user_id", "user-a"] },
      { table: "grocery_items", method: "eq", args: ["grocery_list_id", "list-a"] },
    ]));
  });

  it("submits one atomic write with an expected version and returns authoritative rows", async () => {
    const calls: Call[] = [];
    const db = makeSupabase({ "grocery_lists.select": [{ data: {id:"list-a"}, error:null }], "grocery_items.select": [{ data:[itemRow], error:null }] }, calls);
    const rpc = vi.fn().mockResolvedValue({ data: "next-version", error: null });
    Object.assign(db, { rpc });
    const write = { expected: "old-version", key: crypto.randomUUID() };
    const result = await replaceGroceryList(db, "user-a", "2026-07-12", [item], write);
    expect(result).toHaveLength(1);
    expect(rpc).toHaveBeenCalledWith("apply_log_change", expect.objectContaining({
      p_kind: "replace_grocery", p_owner: "user-a", p_day: "2026-07-12", p_request: write.key, p_revision: write.expected, p_value: [expect.objectContaining({ id: item.id, quantity: 5, category: "Produce", notes: expect.stringContaining("potassium") })],
    }));
    expect(write).toHaveProperty("committed", "next-version");
    expect(calls.every((call) => !["upsert","update","delete"].includes(call.method))).toBe(true);
  });

  it("reports stale writes without issuing a compensating write", async () => {
    const calls: Call[] = [];
    const db = makeSupabase({}, calls);
    Object.assign(db, { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "40001" } }) });
    const write = { expected: "old-version", key: crypto.randomUUID() };
    await expect(replaceGroceryList(db, "user-a", "2026-07-12", [item], write)).rejects.toThrow("Refresh");
    expect(calls).toEqual([]);
  });

  it("rejects malformed dates before issuing a query", async () => {
    const calls: Call[] = [];
    const supabase = makeSupabase({}, calls);
    await expect(loadGroceryList(supabase, "user-a", "07/12/2026"))
      .rejects.toThrow("YYYY-MM-DD");
    expect(calls).toEqual([]);
  });
});
