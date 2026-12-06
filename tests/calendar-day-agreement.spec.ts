import { calendarDate, TIME_ZONE_HEADER } from "../src/lib/calendar-day";
import { expect, test, type Page } from "./helpers/test";

// Preview mode has no signed-in account, so /api/day-log answers
// { signedIn: false } without echoing a date and the server pages take the
// preview branch before reading the fuelwell-time-zone cookie. What preview can
// honestly show is the device half of the contract: the day the client stores
// pick, the zone header they send, and the cookie CalendarDaySync writes for
// server pages all come from one zone and give one local date. That the server
// pages and API routes turn that cookie and header into the same date is only
// provable with an account (see calendar-day.test.ts for the pure function).
const cases = [
  // 23:30 on 3 Dec in Los Angeles is already 4 Dec in UTC: a UTC-based day
  // would be a day ahead.
  { zone: "America/Los_Angeles", instant: "2026-12-04T07:30:00.000Z", local: "2026-12-03", utc: "2026-12-04" },
  // 00:30 on 4 Dec in Auckland is still 3 Dec in UTC: a UTC-based day would
  // be a day behind.
  { zone: "Pacific/Auckland", instant: "2026-12-03T11:30:00.000Z", local: "2026-12-04", utc: "2026-12-03" },
];

const routes = ["/app/dashboard", "/app/nutrition", "/app/daily-review"];

function recordDayLogRequests(page: Page) {
  const requests: { date: string | null; zone: string | undefined }[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/day-log" && request.method() === "GET") {
      requests.push({ date: url.searchParams.get("date"), zone: request.headers()[TIME_ZONE_HEADER] });
    }
  });
  return requests;
}

for (const { zone, instant, local, utc } of cases) {
  test.describe(`${zone} at ${instant}`, () => {
    test.use({ timezoneId: zone });

    test("dashboard, nutrition, daily review and the day-log API use one local date", async ({ page, context }) => {
      await page.clock.install({ time: new Date(instant) });
      const requests = recordDayLogRequests(page);

      for (const route of routes) {
        requests.length = 0;
        await page.goto(route);
        await expect.poll(() => requests.length, { message: `${route} requested the day log` }).toBeGreaterThan(0);

        const browserDates = await page.evaluate(() => ({
          utc: new Date().toISOString().slice(0, 10),
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }));
        expect(browserDates).toEqual({ utc, zone });
        expect(local).not.toBe(utc);

        for (const request of requests) {
          expect(request, route).toEqual({ date: local, zone });
        }
        const cookie = (await context.cookies()).find((entry) => entry.name === "fuelwell-time-zone");
        expect(cookie?.value, route).toBe(zone);
        // The server derives its day from the cookie zone, so it must equal the
        // date the client asked for.
        expect(calendarDate(new Date(instant), cookie!.value)).toBe(local);
      }

      const stored = await page.evaluate(() =>
        Object.keys(localStorage).filter((key) => key.startsWith("fuelwell-day-log-preview-v1:")));
      expect(stored).toEqual([`fuelwell-day-log-preview-v1:${local}`]);

      // The route accepts the zone header the client sends. Preview has no
      // account, so it cannot echo a date back.
      const response = await page.request.get(`/api/day-log?date=${local}`, { headers: { [TIME_ZONE_HEADER]: zone } });
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual({ signedIn: false, meals: [] });
    });
  });
}

test.describe("rollover with the tab open", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("moves the client day and refreshes the server pages after local midnight", async ({ page }) => {
    // 23:59:20 on 3 Dec in Los Angeles.
    await page.clock.install({ time: new Date("2026-12-04T07:59:20.000Z") });
    const requests = recordDayLogRequests(page);
    const serverRefreshes: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("_rsc=") && new URL(request.url()).pathname === "/app/daily-review") {
        serverRefreshes.push(request.url());
      }
    });

    await page.goto("/app/daily-review");
    await expect.poll(() => requests.length).toBeGreaterThan(0);
    expect(requests.every((request) => request.date === "2026-12-03")).toBe(true);
    // The 3 Dec answer must land before the jump: a reply that arrives after
    // midnight is (correctly) dropped as stale, so it would never be cached.
    await expect.poll(() => page.evaluate(() => localStorage.getItem("fuelwell-day-log-preview-v1:2026-12-03") !== null))
      .toBe(true);
    const refreshesBefore = serverRefreshes.length;
    const requestsBefore = requests.length;

    // Jump past midnight; the open tab's midnight timer fires once.
    await page.clock.fastForward(60_000);

    await expect.poll(() => requests.slice(requestsBefore).map((request) => request.date))
      .toContain("2026-12-04");
    expect(requests.slice(requestsBefore).every((request) => request.zone === "America/Los_Angeles")).toBe(true);
    await expect.poll(() => serverRefreshes.length).toBeGreaterThan(refreshesBefore);
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage)
      .filter((key) => key.startsWith("fuelwell-day-log-preview-v1:")).sort()))
      .toEqual(["fuelwell-day-log-preview-v1:2026-12-03", "fuelwell-day-log-preview-v1:2026-12-04"]);
  });
});
