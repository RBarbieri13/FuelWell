import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clearBodyLogWeight, loadBodyLog, saveBodyLogEntry } from "@/lib/body-log-repository";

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
    for (const method of ["select", "eq", "is", "order", "upsert", "delete", "update"]) {
      builder[method] = (...args: unknown[]) => {
        if (method === "upsert" || method === "delete" || method === "update") operation = method;
        calls.push({ table, method, args });
        return builder;
      };
    }
    builder.maybeSingle = () => Promise.resolve(result());
    builder.then = (resolve: (value: ResponseValue) => unknown) =>
      Promise.resolve(result()).then(resolve);
    return builder;
  }
  return { from: (table: string) => chain(table) } as unknown as SupabaseClient;
}

const row = {
  entry_date: "2026-07-12",
  weight_kg: "79.80",
  mood: 4,
  water_ml: 1800,
};

describe("body log repository", () => {
  it("loads only the requested user's entries in date order", async () => {
    const calls: Call[] = [];
    const supabase = makeSupabase({
      "body_log_entries.select": [{ data: [row], error: null }],
    }, calls);

    await expect(loadBodyLog(supabase, "user-a")).resolves.toEqual([{
      date: "2026-07-12",
      weightKg: 79.8,
      mood: 4,
      waterMl: 1800,
    }]);
    expect(calls).toEqual(expect.arrayContaining([
      { table: "body_log_entries", method: "eq", args: ["user_id", "user-a"] },
      { table: "body_log_entries", method: "order", args: ["entry_date", { ascending: true }] },
    ]));
  });

  it("merges partial daily updates and writes a UUID idempotency key", async () => {
    const calls: Call[] = [];
    const supabase = makeSupabase({
      "body_log_entries.select": [
        { data: { weight_kg: 79.8, mood: null, water_ml: 1200 }, error: null },
        { data: [{ ...row, mood: 5, water_ml: 1200 }], error: null },
      ],
      "body_log_entries.upsert": [{ data: null, error: null }],
    }, calls);
    const idempotencyKey = "11111111-1111-4111-8111-111111111111";

    await expect(saveBodyLogEntry(
      supabase,
      "user-a",
      idempotencyKey,
      { date: "2026-07-12", mood: 5 },
    )).resolves.toEqual([expect.objectContaining({ mood: 5, weightKg: 79.8 })]);

    const upsert = calls.find((call) => call.method === "upsert");
    expect(upsert?.args).toEqual([
      expect.objectContaining({
        user_id: "user-a",
        idempotency_key: idempotencyKey,
        entry_date: "2026-07-12",
        weight_kg: 79.8,
        mood: 5,
        water_ml: 1200,
      }),
      { onConflict: "user_id,entry_date" },
    ]);
  });

  it("validates dates, values, and UUIDs before writing", async () => {
    const calls: Call[] = [];
    const supabase = makeSupabase({}, calls);
    await expect(saveBodyLogEntry(
      supabase,
      "user-a",
      "not-a-uuid",
      { date: "2026-07-12", mood: 4 },
    )).rejects.toThrow("UUIDs");
    await expect(saveBodyLogEntry(
      supabase,
      "user-a",
      "11111111-1111-4111-8111-111111111111",
      { date: "07/12/2026", waterMl: 500 },
    )).rejects.toThrow("YYYY-MM-DD");
    await expect(saveBodyLogEntry(
      supabase,
      "user-a",
      "11111111-1111-4111-8111-111111111111",
      { date: "2026-07-12", mood: 6 },
    )).rejects.toThrow("1 to 5");
    expect(calls).toEqual([]);
  });

  describe("clearing a weight", () => {
    it("deletes the row only when mood and water are empty, with both checks in the delete", async () => {
      const calls: Call[] = [];
      const supabase = makeSupabase({
        "body_log_entries.delete": [{ data: [{ entry_date: "2026-07-12" }], error: null }],
        "body_log_entries.select": [{ data: [], error: null }],
      }, calls);

      await expect(clearBodyLogWeight(supabase, "user-a", "2026-07-12")).resolves.toEqual([]);

      const deleteAt = calls.findIndex((call) => call.method === "delete");
      const deleteFilters = calls.slice(deleteAt + 1, deleteAt + 5);
      expect(deleteFilters.map((call) => [call.method, ...call.args])).toEqual([
        ["eq", "user_id", "user-a"],
        ["eq", "entry_date", "2026-07-12"],
        ["is", "mood", null],
        ["is", "water_ml", null],
      ]);
      expect(calls.some((call) => call.method === "update")).toBe(false);
    });

    it("nulls the weight and keeps the row when the delete matched nothing", async () => {
      const calls: Call[] = [];
      const supabase = makeSupabase({
        "body_log_entries.delete": [{ data: [], error: null }],
        "body_log_entries.update": [{ data: null, error: null }],
        "body_log_entries.select": [{ data: [{ ...row, weight_kg: null }], error: null }],
      }, calls);

      await expect(clearBodyLogWeight(supabase, "user-a", "2026-07-12")).resolves.toEqual([
        { date: "2026-07-12", mood: 4, waterMl: 1800 },
      ]);

      const update = calls.find((call) => call.method === "update");
      expect(update?.args).toEqual([expect.objectContaining({ weight_kg: null })]);
      const afterUpdate = calls.slice(calls.indexOf(update!) + 1, calls.indexOf(update!) + 3);
      expect(afterUpdate.map((call) => call.args)).toEqual([["user_id", "user-a"], ["entry_date", "2026-07-12"]]);
    });

    it("keeps a mood written by another request between the Undo tap and the delete", async () => {
      type Row = { user_id: string; entry_date: string; weight_kg: number | null; mood: number | null; water_ml: number | null };
      const rows: Row[] = [{ user_id: "user-a", entry_date: "2026-07-12", weight_kg: 80, mood: null, water_ml: null }];
      const otherTabWritesMood = () => { rows[0].mood = 4; };

      const supabase = {
        from: () => {
          const filters: Array<(row: Row) => boolean> = [];
          let action: "select" | "delete" | "update" = "select";
          let patch: Partial<Row> = {};
          const run = () => {
            if (action === "delete") {
              otherTabWritesMood();
              const gone = rows.filter((row) => filters.every((filter) => filter(row)));
              for (const row of gone) rows.splice(rows.indexOf(row), 1);
              return { data: gone, error: null };
            }
            if (action === "update") {
              rows.filter((row) => filters.every((filter) => filter(row))).forEach((row) => Object.assign(row, patch));
              return { data: null, error: null };
            }
            return { data: rows.filter((row) => filters.every((filter) => filter(row))), error: null };
          };
          const builder: Record<string, unknown> = {
            select: () => builder,
            order: () => builder,
            delete: () => { action = "delete"; return builder; },
            update: (values: Partial<Row>) => { action = "update"; patch = values; return builder; },
            eq: (column: keyof Row, value: unknown) => { filters.push((row) => row[column] === value); return builder; },
            is: (column: keyof Row, value: null) => { filters.push((row) => row[column] === value); return builder; },
            maybeSingle: () => Promise.resolve({ data: (run().data as Row[])[0] ?? null, error: null }),
            then: (resolve: (value: unknown) => unknown) => Promise.resolve(run()).then(resolve),
          };
          return builder;
        },
      } as unknown as SupabaseClient;

      await expect(clearBodyLogWeight(supabase, "user-a", "2026-07-12")).resolves.toEqual([
        { date: "2026-07-12", mood: 4 },
      ]);
      expect(rows).toEqual([expect.objectContaining({ weight_kg: null, mood: 4 })]);
    });
  });
});
