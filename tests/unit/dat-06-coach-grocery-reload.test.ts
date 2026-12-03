import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { commitCoachTool, toolTransaction } from "@/lib/coach/tool-transaction";
import { loadGroceryList } from "@/lib/grocery-repository";
import { toCoachGrocery } from "@/lib/use-grocery-list";
import { makeCtx } from "./helpers";

type Row = {
  id: string; name: string; quantity: number | null; unit: string | null; quantity_text: string | null;
  category: string; checked: boolean; position: number; notes: string;
};
type CommitArgs = { p_grocery: Array<{ id: string; name: string; quantity: number | null; unit: string | null; quantity_text: string; checked: boolean }> };

const rows: Row[] = [];
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

// Stands in for save_coach_grocery_change, which is called by commit_coach_tool.
// The guard test below ties this stand-in to the migration text.
function applyGroceryChange(args: CommitArgs) {
  const kept = new Set(args.p_grocery.map((item) => item.id));
  args.p_grocery.forEach((item, position) => {
    const existing = rows.find((row) => row.id === item.id);
    if (existing) {
      Object.assign(existing, {
        name: item.name, quantity: item.quantity, unit: item.unit, quantity_text: item.quantity_text,
        checked: item.checked, position,
      });
    } else {
      rows.push({
        id: item.id, name: item.name, quantity: item.quantity, unit: item.unit, quantity_text: item.quantity_text,
        category: "Other", checked: item.checked, position, notes: '{"source":"Coach"}',
      });
    }
  });
  for (let i = rows.length - 1; i >= 0; i -= 1) if (!kept.has(rows[i].id)) rows.splice(i, 1);
}

vi.mock("@/lib/coach/service-client", () => ({
  createCoachServiceClient: () => ({
    rpc: (_name: string, args: CommitArgs & { p_result: unknown }) => ({
      setHeader: async () => {
        applyGroceryChange(args);
        return { data: args.p_result, error: null };
      },
    }),
  }),
}));

function readerFor(table: Row[]) {
  const query = (name: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "order"]) chain[method] = () => chain;
    chain.maybeSingle = async () => ({ data: { id: "list-1" }, error: null });
    chain.then = (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data: name === "grocery_items" ? [...table].sort((a, b) => a.position - b.position) : null, error: null }).then(resolve);
    return chain;
  };
  return { from: query } as unknown as SupabaseClient;
}

const note = (source: string, extra: object = {}) => JSON.stringify({ source, ...extra });
function seed() {
  rows.splice(0, rows.length,
    { id: id(1), name: "Chicken breast", quantity: 2, unit: "lb", quantity_text: "2 lb", category: "Protein", checked: false, position: 0, notes: note("Chicken Bowl", { servingSize: "4 oz" }) },
    { id: id(2), name: "Brown rice", quantity: 1, unit: "bag", quantity_text: "1 bag", category: "Pantry", checked: false, position: 1, notes: note("Chicken Bowl") },
    { id: id(3), name: "Spinach", quantity: 1, unit: "bag", quantity_text: "1 bag", category: "Produce", checked: false, position: 2, notes: note("Green Smoothie", { vitaminBenefit: "iron" }) },
    { id: id(4), name: "Paper towels", quantity: 1, unit: "item", quantity_text: "1 item", category: "Other", checked: false, position: 3, notes: note("Manual") },
  );
}

const bySource = (items: Awaited<ReturnType<typeof loadGroceryList>>, source: string) =>
  items.filter((item) => (item.source || "Added manually") === source).map((item) => item.id).sort();

async function runCoachTool(name: string, input: unknown, grocery: ReturnType<typeof toCoachGrocery>) {
  const { ctx } = makeCtx({ grocery });
  const tool = getTool(name)!;
  const result = await tool.run(tool.schema.parse(input), ctx);
  const tx = toolTransaction("owner", "conversation", `turn-${name}`, 1, name, input)!;
  await commitCoachTool(tx, "revision", "UTC", "trace", result, ctx);
}

describe("DAT-06.05 a Coach grocery change keeps source and category through a reload", () => {
  it("add and check leave every recipe's item set, category and details intact", async () => {
    seed();
    const db = readerFor(rows);
    const before = await loadGroceryList(db, "owner", "2026-12-03");
    expect(bySource(before, "Chicken Bowl")).toEqual([id(2), id(1)].sort());

    await runCoachTool("add_grocery_item", { name: "Milk" }, toCoachGrocery(before));
    const afterAdd = await loadGroceryList(db, "owner", "2026-12-03");
    await runCoachTool("check_grocery_item", { item: "Spinach" }, toCoachGrocery(afterAdd));
    const reloaded = await loadGroceryList(db, "owner", "2026-12-03");

    for (const source of ["Chicken Bowl", "Green Smoothie", "Manual"]) {
      expect(bySource(reloaded, source)).toEqual(bySource(before, source));
    }
    expect(reloaded.filter((item) => item.source === "Coach").map((item) => item.name)).toEqual(["Milk"]);
    expect(reloaded.find((item) => item.id === id(3))).toMatchObject({
      checked: true, category: "Produce", source: "Green Smoothie", vitaminBenefit: "iron",
    });
    expect(reloaded.find((item) => item.id === id(1))).toMatchObject({
      category: "Protein", source: "Chicken Bowl", servingSize: "4 oz",
    });
    expect(reloaded.find((item) => item.name === "Milk")).toMatchObject({ category: "Other", source: "Coach" });
    expect(reloaded.filter((item) => item.name === "Milk")).toHaveLength(1);
  });

  it("the stand-in matches the migration: conflict updates leave category and notes alone", () => {
    const sql = readFileSync("supabase/migrations/20261118000200_coach_atomic_confirmations.sql", "utf8");
    const start = sql.indexOf("CREATE FUNCTION public.save_coach_grocery_change(");
    const body = sql.slice(start, sql.indexOf("$$;", start));
    const update = body.slice(body.indexOf("ON CONFLICT(id) DO UPDATE SET"), body.indexOf("WHERE grocery_items.user_id"));
    expect(update).toContain("quantity_text=excluded.quantity_text");
    expect(update).not.toMatch(/category\s*=/);
    expect(update).not.toMatch(/notes\s*=/);
    expect(body).toContain("'Other'");
    expect(body).toContain("'{\"source\":\"Coach\"}'");
  });
});
