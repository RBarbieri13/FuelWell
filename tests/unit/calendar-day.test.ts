import { afterEach, expect, it, vi } from "vitest";
import { calendarDate, localDayBounds, observeCalendarDay } from "@/lib/calendar-day";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it("uses the current local day at UTC midnight, through travel and daylight saving", () => {
  const evening = new Date("2026-11-11T02:00:00Z");
  expect(calendarDate(evening, "America/Chicago")).toBe("2026-11-10");
  expect(calendarDate(evening, "Asia/Tokyo")).toBe("2026-11-11");
  expect(calendarDate(new Date("2026-11-11T00:00:00Z"), "America/Chicago")).toBe("2026-11-10");
  expect(localDayBounds("2026-03-08", "America/Chicago")).toEqual({
    start: "2026-03-08T06:00:00.000Z", end: "2026-03-09T05:00:00.000Z",
  });
  expect(localDayBounds("2026-11-01", "America/Chicago")).toEqual({
    start: "2026-11-01T05:00:00.000Z", end: "2026-11-02T06:00:00.000Z",
  });
});
it("updates a continuously open tab at midnight and catches up after suspension", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 10, 23, 59, 59));
  const win = new EventTarget();
  vi.stubGlobal("window", win); vi.stubGlobal("document", new EventTarget());
  const refresh = vi.fn();
  const stop = observeCalendarDay(refresh);
  vi.advanceTimersByTime(1000);
  expect(refresh).toHaveBeenCalledTimes(1);
  vi.setSystemTime(new Date(2026, 10, 12, 12));
  win.dispatchEvent(new Event("focus"));
  expect(refresh).toHaveBeenCalledTimes(2);
  stop();
});
