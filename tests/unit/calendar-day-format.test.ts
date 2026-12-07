import { describe, expect, it } from "vitest";
import {
  formatClockTime,
  formatDateRange,
  formatDateTime,
  formatDateWithYear,
  formatLongDate,
  formatMonthDay,
  formatShortDate,
  formatWeekday,
} from "@/lib/calendar-day";

describe("calendar dates", () => {
  it("writes month before day in the settled formats", () => {
    expect(formatLongDate("2026-12-05")).toBe("Saturday, Dec 5");
    expect(formatShortDate("2026-12-05")).toBe("Sat, Dec 5");
    expect(formatMonthDay("2026-11-08")).toBe("Nov 8");
    expect(formatDateWithYear("2026-12-05")).toBe("Dec 5, 2026");
    expect(formatDateRange("2026-11-30", "2026-12-06")).toBe("Nov 30 to Dec 6");
    expect(formatWeekday("2026-11-30")).toBe("Monday");
    expect(formatWeekday("2026-11-30", "short")).toBe("Mon");
  });

  it("keeps the civil day whatever the device zone", () => {
    expect(formatShortDate("2026-01-01")).toBe("Thu, Jan 1");
    expect(formatShortDate("2028-02-29")).toBe("Tue, Feb 29");
  });

  it("rejects text that is not a calendar date", () => {
    expect(() => formatLongDate("Dec 5")).toThrow("Invalid calendar date.");
  });
});

describe("clock times", () => {
  it("always carries AM or PM, with a plain space", () => {
    expect(formatClockTime("2026-12-05T12:37:00Z", "America/Chicago")).toBe("6:37 AM");
    expect(formatClockTime("2026-12-05T23:05:00Z", "America/Chicago")).toBe("5:05 PM");
    expect(formatClockTime("2026-12-05T06:00:00Z", "UTC")).toBe("6:00 AM");
    expect(formatClockTime("2026-12-05T00:15:00Z", "UTC")).toBe("12:15 AM");
  });

  it("reads the instant in the given zone, date included", () => {
    expect(formatDateTime("2026-12-06T02:10:00Z", "America/Chicago")).toBe("Dec 5, 8:10 PM");
    expect(formatDateTime("2026-12-06T02:10:00Z", "Asia/Tokyo")).toBe("Dec 6, 11:10 AM");
  });

  it("returns nothing for an unreadable instant", () => {
    expect(formatClockTime("not a time", "UTC")).toBe("");
    expect(formatDateTime("not a time", "UTC")).toBe("");
  });
});
