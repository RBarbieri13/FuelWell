import { afterEach, describe, expect, it, vi } from "vitest";

const cookieJar = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "fuelwell-time-zone" && cookieJar.value ? { value: cookieJar.value } : undefined),
    getAll: () => [],
    set: () => {},
  }),
}));

type Filter = [op: string, column: string, value: unknown];
const db = vi.hoisted(() => ({
  queries: [] as Array<{ table: string; filters: Filter[] }>,
  rpcs: [] as Array<{ name: string; args: Record<string, unknown> }>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-a" } }, error: null }) },
    from(table: string) {
      const query = { table, filters: [] as Filter[] };
      db.queries.push(query);
      const result = () =>
        table === "coach_action_revisions" ? { data: { revision: "rev-1" }, error: null } : { data: [], error: null };
      const builder = {
        select: () => builder,
        eq: (column: string, value: unknown) => { query.filters.push(["eq", column, value]); return builder; },
        gte: (column: string, value: unknown) => { query.filters.push(["gte", column, value]); return builder; },
        lt: (column: string, value: unknown) => { query.filters.push(["lt", column, value]); return builder; },
        order: () => builder,
        single: async () => result(),
        then: (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
          Promise.resolve(result()).then(resolve, reject),
      };
      return builder;
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      db.rpcs.push({ name, args });
      return { data: "rev-2", error: null };
    },
  }),
}));

import { GET, POST } from "@/app/api/day-log/route";
import { deviceTimeZone, localDayBounds, TIME_ZONE_HEADER } from "@/lib/calendar-day";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";
import { serverCalendarDay } from "@/lib/server-calendar-day";

const RealDateTimeFormat = Intl.DateTimeFormat;

// Intl resolves the device zone only when no timeZone is given.
function setDeviceZone(zone: string) {
  vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
    return new RealDateTimeFormat(locales, options?.timeZone ? options : { ...options, timeZone: zone });
  } as unknown as typeof Intl.DateTimeFormat);
}

function at(instant: string, zone: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(instant));
  cookieJar.value = zone;
  setDeviceZone(zone);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
}

function mealReadBounds() {
  const meals = db.queries.filter((query) => query.table === "meals");
  return meals.map((query) => ({
    user: query.filters.find(([op, column]) => op === "eq" && column === "user_id")?.[2],
    start: query.filters.find(([op]) => op === "gte")?.[2],
    end: query.filters.find(([op]) => op === "lt")?.[2],
  }));
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  cookieJar.value = undefined;
  db.queries.length = 0;
  db.rpcs.length = 0;
});

// 2026-03-08T04:30Z is 22:30 on 7 March in Chicago (CST, UTC-6, hours before
// the DST change). 2026-11-11T12:30Z is 01:30 on 12 November in Auckland (NZDT, UTC+13).
const cases: Array<[zone: string, instant: string, local: string, utc: string]> = [
  ["America/Chicago", "2026-03-08T04:30:00Z", "2026-03-07", "2026-03-08"],
  ["Pacific/Auckland", "2026-11-11T12:30:00Z", "2026-11-12", "2026-11-11"],
];

describe("DAT-07.04 the day-log API route uses the same day as the server page and the client", () => {
  for (const [zone, instant, local, utc] of cases) {
    describe(`${zone} at ${instant}`, () => {
      it("server page, client helper and the route's default day all name the local day, not the UTC day", async () => {
        at(instant, zone);
        expect(new Date().toISOString().slice(0, 10)).toBe(utc);
        expect(deviceTimeZone()).toBe(zone);
        expect(await serverCalendarDay()).toEqual({ date: local, timeZone: zone });
        expect(todayIsoDate()).toBe(local);

        const response = await GET(new Request("http://localhost/api/day-log", { headers: { [TIME_ZONE_HEADER]: zone } }));
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body).toMatchObject({ signedIn: true, userId: "user-a", date: local, meals: [] });
        expect(mealReadBounds()).toEqual([{ user: "user-a", ...localDayBounds(local, zone) }]);
        expect(mealReadBounds()[0]).not.toMatchObject(localDayBounds(utc, zone));
      });

      it("the client's GET for today reads the rows of the local day", async () => {
        at(instant, zone);
        // The request use-day-log sends: today's date from the device zone, and the zone in a header.
        const url = `http://localhost/api/day-log?date=${encodeURIComponent(todayIsoDate())}`;
        const response = await GET(new Request(url, { headers: { [TIME_ZONE_HEADER]: deviceTimeZone() } }));
        const body = await response.json();
        expect(body.date).toBe((await serverCalendarDay()).date);
        expect(body.date).toBe(local);
        expect(mealReadBounds()).toEqual([{ user: "user-a", ...localDayBounds(local, zone) }]);
      });

      it("the client's POST writes the meal to the local day and reads that day back", async () => {
        at(instant, zone);
        const meal = {
          id: "11111111-1111-4111-8111-111111111111",
          mealType: "dinner",
          name: "Late dinner",
          loggedAt: new Date().toISOString(),
          items: [{
            id: "22222222-2222-4222-8222-222222222222",
            name: "Rice", servings: 1, calories: 200, protein: 4, carbs: 44, fat: 0.4,
          }],
        };
        const response = await POST(new Request("http://localhost/api/day-log", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": "request-1",
            [TIME_ZONE_HEADER]: deviceTimeZone(),
            [EXPECTED_OWNER_HEADER]: "user-a",
          },
          body: JSON.stringify({ date: todayIsoDate(), meal }),
        }));
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body).toMatchObject({ signedIn: true, revision: "rev-2", userId: "user-a", date: local });

        expect(db.rpcs).toHaveLength(1);
        expect(db.rpcs[0]).toMatchObject({
          name: "apply_log_change",
          args: { p_owner: "user-a", p_day: local, p_zone: zone, p_kind: "save_meal" },
        });
        expect(db.rpcs[0].args.p_day).toBe((await serverCalendarDay()).date);
        expect(mealReadBounds()).toEqual([{ user: "user-a", ...localDayBounds(local, zone) }]);
        // The meal's own instant falls inside the local day the route wrote and read.
        const { start, end } = localDayBounds(local, zone);
        expect(meal.loggedAt >= start && meal.loggedAt < end).toBe(true);
      });
    });
  }
});
