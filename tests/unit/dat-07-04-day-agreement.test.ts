import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarDate, deviceTimeZone, requestTimeZone, TIME_ZONE_HEADER } from "@/lib/calendar-day";

const cookieJar = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => name === "fuelwell-time-zone" && cookieJar.value ? { value: cookieJar.value } : undefined }),
}));

import { serverCalendarDay } from "@/lib/server-calendar-day";

const RealDateTimeFormat = Intl.DateTimeFormat;
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); cookieJar.value = undefined; });

// Intl resolves the device zone only when no timeZone is given.
function setDeviceZone(zone: string) {
  vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
    return new RealDateTimeFormat(locales, options?.timeZone ? options : { ...options, timeZone: zone });
  } as unknown as typeof Intl.DateTimeFormat);
}

async function resolveAllThree(instant: string, zone: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(instant));
  cookieJar.value = zone;
  setDeviceZone(zone);
  const server = (await serverCalendarDay()).date;
  // The same expression the day-log GET route uses when the date is omitted.
  const request = new Request("http://localhost/api/day-log", { headers: { [TIME_ZONE_HEADER]: zone } });
  const api = calendarDate(new Date(), requestTimeZone(request));
  const client = calendarDate(new Date(), deviceTimeZone());
  return { server, api, client };
}

describe("server page, API route and client store resolve the same day", () => {
  // Local midnight is 2026-11-11T15:00:00Z in Tokyo (UTC+9) and 2026-11-11T06:00:00Z in Chicago (UTC-6, standard time).
  const cases: Array<[string, string, string, string]> = [
    ["Asia/Tokyo", "1 second before local midnight", "2026-11-11T14:59:59Z", "2026-11-11"],
    ["Asia/Tokyo", "at local midnight", "2026-11-11T15:00:00Z", "2026-11-12"],
    ["Asia/Tokyo", "1 second after local midnight", "2026-11-11T15:00:01Z", "2026-11-12"],
    ["America/Chicago", "1 second before local midnight", "2026-11-11T05:59:59Z", "2026-11-10"],
    ["America/Chicago", "at local midnight", "2026-11-11T06:00:00Z", "2026-11-11"],
    ["America/Chicago", "1 second after local midnight", "2026-11-11T06:00:01Z", "2026-11-11"],
  ];
  for (const [zone, label, instant, expected] of cases) {
    it(`${zone}, ${label}`, async () => {
      expect(await resolveAllThree(instant, zone)).toEqual({ server: expected, api: expected, client: expected });
    });
  }

  it("falls back to UTC on the server for a missing or unknown cookie, like a request without the header", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T23:30:00Z"));
    expect(await serverCalendarDay()).toEqual({ date: "2026-11-11", timeZone: "UTC" });
    cookieJar.value = "Not/AZone";
    expect(await serverCalendarDay()).toEqual({ date: "2026-11-11", timeZone: "UTC" });
  });

  it("rejects an invalid zone header instead of guessing a day", () => {
    const request = new Request("http://localhost/api/day-log", { headers: { [TIME_ZONE_HEADER]: "Not/AZone" } });
    expect(() => requestTimeZone(request)).toThrow("Invalid calendar time zone.");
  });
});
