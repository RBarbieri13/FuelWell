import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadGroceryList, replaceGroceryList } from "@/lib/grocery-repository";
import type { RichGroceryItem } from "@/lib/use-grocery-list";

function makeSupabase(rows: unknown[]) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "in"]) builder[method] = () => builder;
  builder.maybeSingle = () => Promise.resolve({ data: { id: "list-a" }, error: null });
  builder.single = builder.maybeSingle;
  builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve);
  return { from: () => builder } as unknown as SupabaseClient;
}

const base: RichGroceryItem = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Olive oil",
  amount: "1 bottle",
  category: "Pantry",
  source: "Manual",
  checked: false,
};

describe("grocery have-at-home flag (PLN-11)", () => {
  it("is written into the notes JSON only when set", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "v2", error: null });
    const db = Object.assign(makeSupabase([]), { rpc });
    await replaceGroceryList(db, "user-a", "2026-12-05", [{ ...base, have: true }, { ...base, id: "22222222-2222-4222-8222-222222222222", name: "Salt" }], { expected: "v1", key: crypto.randomUUID() });
    const [first, second] = rpc.mock.calls[0][1].p_value as { notes: string }[];
    expect(JSON.parse(first.notes)).toMatchObject({ have: true });
    expect(JSON.parse(second.notes)).not.toHaveProperty("have");
  });

  it("is read back from stored notes", async () => {
    const db = makeSupabase([
      { id: base.id, name: "Olive oil", quantity: 1, unit: "bottle", quantity_text: "1 bottle", category: "Pantry", checked: false, position: 0, notes: JSON.stringify({ source: "Manual", have: true }) },
      { id: "22222222-2222-4222-8222-222222222222", name: "Salt", quantity: 1, unit: "item", quantity_text: "1", category: "Pantry", checked: false, position: 1, notes: JSON.stringify({ source: "Manual" }) },
    ]);
    const items = await loadGroceryList(db, "user-a", "2026-12-05");
    expect(items[0].have).toBe(true);
    expect(items[1]).not.toHaveProperty("have");
  });
});
