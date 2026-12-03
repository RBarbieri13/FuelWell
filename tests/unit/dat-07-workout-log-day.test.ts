import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ loadWorkoutLog: vi.fn(), readLogRevision: vi.fn() }));

vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
}));
vi.mock("@/lib/workout-log-repository", () => ({
  loadWorkoutLog: mocks.loadWorkoutLog, saveWorkoutEntry: vi.fn(), deleteWorkoutEntry: vi.fn(),
}));
vi.mock("@/lib/log-transaction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/log-transaction")>()),
  readLogRevision: mocks.readLogRevision,
}));

import { GET } from "@/app/api/workout-log/route";

function read(zone?: string, query = "") {
  return GET(new Request(`https://fuelwell.test/api/workout-log${query}`, {
    headers: zone ? { "x-fuelwell-time-zone": zone } : {},
  }));
}

beforeEach(() => {
  vi.useFakeTimers();
  // 13:00 UTC is 01:00 on the 16th in Auckland and 06:00 on the 15th in Los Angeles.
  vi.setSystemTime(new Date("2026-06-15T13:00:00.000Z"));
  mocks.loadWorkoutLog.mockResolvedValue([]);
  mocks.readLogRevision.mockResolvedValue("1");
});
afterEach(() => vi.useRealTimers());

describe("workout-log day when the client sends no date", () => {
  it("resolves the day in a zone east of UTC", async () => {
    const body = await (await read("Pacific/Auckland")).json();
    expect(body.date).toBe("2026-06-16");
    expect(mocks.loadWorkoutLog).toHaveBeenCalledWith(expect.anything(), "u1", "2026-06-16");
  });

  it("resolves the day in a zone west of UTC", async () => {
    const body = await (await read("America/Los_Angeles")).json();
    expect(body.date).toBe("2026-06-15");
  });

  it("uses UTC, the same default as the other routes, when no zone is sent", async () => {
    expect((await (await read()).json()).date).toBe("2026-06-15");
  });

  it("rejects an unknown zone only when it is needed", async () => {
    expect((await read("Mars/Olympus")).status).toBe(400);
    const withDate = await read("Mars/Olympus", "?date=2026-06-14");
    expect(withDate.status).toBe(200);
    expect((await withDate.json()).date).toBe("2026-06-14");
  });
});
