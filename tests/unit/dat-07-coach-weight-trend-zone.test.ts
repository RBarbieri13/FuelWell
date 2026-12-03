import { afterEach, describe, expect, it } from "vitest";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import type { BodyLogEntry } from "@/lib/coach/types";
import { makeCtx } from "./helpers";

const originalZone = process.env.TZ;
afterEach(() => {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
});

function entry(date: string, weightKg: number): BodyLogEntry {
  return { id: `w-${date}`, date, weightKg } as BodyLogEntry;
}

async function windowDates(zone: string, today: string, window: "30d" | "90d", dates: string[]) {
  process.env.TZ = zone;
  const { ctx } = makeCtx({ date: today, bodyLog: dates.map((date, index) => entry(date, 80 - index)) });
  const tool = getTool("get_weight_trend")!;
  const result = await tool.run(tool.schema.parse({ window }), ctx);
  return (result.artifact as unknown as { series: Array<{ date: string }> }).series.map((point) => point.date);
}

// 2026-12-03 minus 30 days is 2026-11-03; minus 90 days is 2026-09-04.
describe("DAT-07.01 Coach weight trend uses the user's calendar day, not the server zone", () => {
  it.each([
    "UTC",
    "Asia/Tokyo",
    "Pacific/Auckland",
    "Pacific/Kiritimati",
    "America/Los_Angeles",
    "Pacific/Honolulu",
  ])("keeps exactly the entries from the cutoff day on in %s", async (zone) => {
    const dates = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-12-03"];
    expect(await windowDates(zone, "2026-12-03", "30d", dates)).toEqual(["2026-11-03", "2026-11-04", "2026-12-03"]);
  });

  it.each(["Asia/Tokyo", "America/Los_Angeles"])("steps a 90 day window exactly in %s", async (zone) => {
    // The 90 day window crosses the autumn clock change in Los Angeles.
    const dates = ["2026-09-03", "2026-09-04", "2026-09-05"];
    expect(await windowDates(zone, "2026-12-03", "90d", dates)).toEqual(["2026-09-04", "2026-09-05"]);
  });
});
