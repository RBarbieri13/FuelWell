import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calendarDate, localDayBounds, observeCalendarDay } from "@/lib/calendar-day";

const refresh = vi.hoisted(() => vi.fn());
const effects = vi.hoisted(() => ({ cleanups: [] as Array<() => void> }));

vi.mock("react", () => ({
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (cleanup) effects.cleanups.push(cleanup);
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { CalendarDaySync } from "@/components/calendar-day-sync";

const RealDateTimeFormat = Intl.DateTimeFormat;
let deviceZone = "UTC";

// Intl resolves the device zone only when no timeZone is given, so injecting it
// here simulates a device zone change without touching the process TZ.
function stubDeviceZone() {
  vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
    return new RealDateTimeFormat(locales, options?.timeZone ? options : { ...options, timeZone: deviceZone });
  } as unknown as typeof Intl.DateTimeFormat);
}

function stubBrowser() {
  const win = new EventTarget();
  const doc = new EventTarget();
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  return { win, doc };
}

beforeEach(() => {
  deviceZone = "UTC";
  refresh.mockReset();
  effects.cleanups.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("localDayBounds east of UTC and outside Chicago", () => {
  it("returns a 23 hour and a 25 hour day for Berlin", () => {
    expect(localDayBounds("2026-03-29", "Europe/Berlin")).toEqual({
      start: "2026-03-28T23:00:00.000Z", end: "2026-03-29T22:00:00.000Z",
    });
    expect(localDayBounds("2026-10-25", "Europe/Berlin")).toEqual({
      start: "2026-10-24T22:00:00.000Z", end: "2026-10-25T23:00:00.000Z",
    });
  });

  it("handles southern hemisphere and half hour daylight saving", () => {
    expect(localDayBounds("2026-10-04", "Australia/Sydney")).toEqual({
      start: "2026-10-03T14:00:00.000Z", end: "2026-10-04T13:00:00.000Z",
    });
    const lordHowe = localDayBounds("2026-10-04", "Australia/Lord_Howe");
    expect((Date.parse(lordHowe.end) - Date.parse(lordHowe.start)) / 60000).toBe(23 * 60 + 30);
  });

  it("starts a day that begins at a daylight saving jump (Havana) at the right instant", () => {
    const { start, end } = localDayBounds("2026-03-08", "America/Havana");
    expect(calendarDate(new Date(start), "America/Havana")).toBe("2026-03-08");
    expect(calendarDate(new Date(Date.parse(start) - 1), "America/Havana")).toBe("2026-03-07");
    expect(calendarDate(new Date(Date.parse(end) - 1), "America/Havana")).toBe("2026-03-08");
    expect(calendarDate(new Date(end), "America/Havana")).toBe("2026-03-09");
  });

  it("covers exactly one civil date across zones and boundary dates", () => {
    const zones = ["UTC", "America/Los_Angeles", "Asia/Tokyo", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Kolkata", "Europe/London"];
    for (const zone of zones) {
      for (const date of ["2026-01-01", "2026-03-08", "2026-03-29", "2026-11-01", "2026-12-31"]) {
        const { start, end } = localDayBounds(date, zone);
        expect(calendarDate(new Date(start), zone)).toBe(date);
        expect(calendarDate(new Date(Date.parse(start) - 1), zone)).not.toBe(date);
        expect(calendarDate(new Date(Date.parse(end) - 1), zone)).toBe(date);
        expect(calendarDate(new Date(end), zone)).not.toBe(date);
      }
    }
  });

  it("rejects dates that are not on the calendar", () => {
    expect(() => localDayBounds("2026-02-30", "Asia/Tokyo")).toThrow("Invalid calendar date.");
    expect(() => localDayBounds("2026-2-3", "Asia/Tokyo")).toThrow("Invalid calendar date.");
  });
});

describe("observeCalendarDay events", () => {
  it("refreshes on visibilitychange after the day changed, and not within one day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-10T09:00:00Z"));
    const { doc } = stubBrowser();
    const stop = observeCalendarDay(refresh);
    vi.setSystemTime(new Date("2026-11-10T18:00:00Z"));
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).not.toHaveBeenCalled();
    vi.setSystemTime(new Date("2026-11-11T08:00:00Z"));
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(1);
    stop();
  });

  it("stops listening for visibilitychange and focus after cleanup", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-10T09:00:00Z"));
    const { win, doc } = stubBrowser();
    const stop = observeCalendarDay(refresh);
    stop();
    vi.setSystemTime(new Date("2026-11-12T09:00:00Z"));
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("focus"));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes when the device time zone changes while the tab stays open", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T02:00:00Z"));
    stubDeviceZone();
    deviceZone = "America/Chicago";
    const { win, doc } = stubBrowser();
    const stop = observeCalendarDay(refresh);
    win.dispatchEvent(new Event("focus"));
    expect(refresh).not.toHaveBeenCalled();
    deviceZone = "Asia/Tokyo";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(1);
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(1);
    stop();
  });

  it("refreshes when a zone change keeps the same calendar date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T12:00:00Z"));
    stubDeviceZone();
    deviceZone = "Europe/London";
    const { win } = stubBrowser();
    const stop = observeCalendarDay(refresh);
    deviceZone = "Europe/Berlin";
    win.dispatchEvent(new Event("focus"));
    expect(refresh).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe("CalendarDaySync", () => {
  function stubCookieJar(initial: string) {
    const jar = new Map<string, string>();
    for (const part of initial.split("; ").filter(Boolean)) jar.set(part.split("=")[0], part.split("=")[1]);
    const writes: string[] = [];
    const doc = Object.assign(new EventTarget(), {});
    Object.defineProperty(doc, "cookie", {
      get: () => [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
      set: (value: string) => { writes.push(value); const [pair] = value.split(";"); jar.set(pair.split("=")[0], pair.split("=")[1]); },
    });
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", new EventTarget());
    return { jar, writes, doc };
  }

  it("writes the zone cookie and refreshes when the cookie is missing and the device is not UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T12:00:00Z"));
    stubDeviceZone();
    deviceZone = "Asia/Tokyo";
    const { jar, writes } = stubCookieJar("theme=dark");
    CalendarDaySync();
    expect(jar.get("fuelwell-time-zone")).toBe("Asia/Tokyo");
    expect(writes).toHaveLength(1);
    expect(writes[0]).toContain("Path=/");
    expect(writes[0]).toContain("SameSite=Lax");
    expect(refresh).toHaveBeenCalledTimes(1);
    effects.cleanups.forEach((cleanup) => cleanup());
  });

  it("writes the cookie without refreshing when the missing cookie matches the UTC default", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T12:00:00Z"));
    stubDeviceZone();
    const { writes } = stubCookieJar("");
    CalendarDaySync();
    expect(writes).toHaveLength(1);
    expect(refresh).not.toHaveBeenCalled();
    effects.cleanups.forEach((cleanup) => cleanup());
  });

  it("does nothing when the cookie already matches the device zone", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T12:00:00Z"));
    stubDeviceZone();
    deviceZone = "America/Chicago";
    const { writes } = stubCookieJar("fuelwell-time-zone=America/Chicago");
    CalendarDaySync();
    expect(writes).toHaveLength(0);
    expect(refresh).not.toHaveBeenCalled();
    effects.cleanups.forEach((cleanup) => cleanup());
  });

  it("replaces a stale cookie and refreshes after the device zone changes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T12:00:00Z"));
    stubDeviceZone();
    deviceZone = "Europe/Berlin";
    const { jar } = stubCookieJar("fuelwell-time-zone=America/Chicago");
    CalendarDaySync();
    expect(jar.get("fuelwell-time-zone")).toBe("Europe/Berlin");
    expect(refresh).toHaveBeenCalledTimes(1);
    effects.cleanups.forEach((cleanup) => cleanup());
  });

  it("refreshes at a day rollover without rewriting the cookie, and stops after unmount", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T12:00:00Z"));
    stubDeviceZone();
    deviceZone = "Asia/Tokyo";
    const { writes, doc } = stubCookieJar("fuelwell-time-zone=Asia/Tokyo");
    CalendarDaySync();
    expect(refresh).not.toHaveBeenCalled();
    vi.setSystemTime(new Date("2026-11-12T12:00:00Z"));
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(writes).toHaveLength(0);
    effects.cleanups.forEach((cleanup) => cleanup());
    vi.setSystemTime(new Date("2026-11-13T12:00:00Z"));
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
