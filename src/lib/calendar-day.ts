export const TIME_ZONE_HEADER = "x-fuelwell-time-zone";

export function deviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function calendarDate(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(instant);
  const field = (name: string) => parts.find((part) => part.type === name)!.value;
  return `${field("year")}-${field("month")}-${field("day")}`;
}

export function requestTimeZone(request: Request) {
  const zone = request.headers.get(TIME_ZONE_HEADER) || "UTC";
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    throw new Error("Invalid calendar time zone.");
  }
}

// Locate the first instant in each civil date, including 23- and 25-hour days
// and jurisdictions whose offset changes at midnight.
export function localDayBounds(date: string, timeZone = "UTC") {
  const noon = new Date(date + "T12:00:00.000Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(noon.getTime()) ||
      noon.toISOString().slice(0, 10) !== date) throw new Error("Invalid calendar date.");
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  });
  function boundary(label: string) {
    let low = noon.getTime() - 48 * 3600000;
    let high = noon.getTime() + 48 * 3600000;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (formatter.format(mid) < label) low = mid + 1;
      else high = mid;
    }
    return new Date(low).toISOString();
  }
  const start = boundary(date);
  noon.setUTCDate(noon.getUTCDate() + 1);
  return { start, end: boundary(noon.toISOString().slice(0, 10)) };
}

export function observeCalendarDay(refresh: () => void) {
  let key = calendarDate(new Date(), deviceTimeZone()) + deviceTimeZone();
  let timer: ReturnType<typeof setTimeout>;
  function check() {
    clearTimeout(timer);
    const now = new Date();
    const zone = deviceTimeZone();
    const next = calendarDate(now, zone) + zone;
    if (key !== next) {
      key = next;
      refresh();
    }
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    timer = setTimeout(check, Math.min(60_000, midnight.getTime() - now.getTime()));
  }
  check();
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}

// Display formats settled for 3.0: month before day, times always with AM or PM.
// Civil dates ("YYYY-MM-DD") are read at UTC noon so no zone can move them a day;
// instants take an explicit zone, the device's by default.
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function civil(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error("Invalid calendar date.");
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const weekday = new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
  return { year, month, day, weekday };
}

/** "Saturday" or "Sat". */
export function formatWeekday(date: string, length: "long" | "short" = "long") {
  const { weekday } = civil(date);
  return (length === "long" ? LONG_WEEKDAYS : SHORT_WEEKDAYS)[weekday];
}

/** "Dec 5". */
export function formatMonthDay(date: string) {
  const { month, day } = civil(date);
  return `${SHORT_MONTHS[month - 1]} ${day}`;
}

/** "Saturday, Dec 5". */
export function formatLongDate(date: string) {
  return `${formatWeekday(date, "long")}, ${formatMonthDay(date)}`;
}

/** "Sat, Dec 5". */
export function formatShortDate(date: string) {
  return `${formatWeekday(date, "short")}, ${formatMonthDay(date)}`;
}

/** "Dec 5, 2026". */
export function formatDateWithYear(date: string) {
  return `${formatMonthDay(date)}, ${civil(date).year}`;
}

/** "Nov 30 to Dec 6". */
export function formatDateRange(start: string, end: string) {
  return `${formatMonthDay(start)} to ${formatMonthDay(end)}`;
}

/** "6:37 AM" for an instant, in the given zone. */
export function formatClockTime(instant: Date | string | number, timeZone = deviceTimeZone()) {
  const at = new Date(instant);
  if (Number.isNaN(at.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true })
    .format(at)
    .replace(/[  ]/g, " ");
}

/** "Dec 5, 6:37 AM" for an instant, in the given zone. */
export function formatDateTime(instant: Date | string | number, timeZone = deviceTimeZone()) {
  const at = new Date(instant);
  if (Number.isNaN(at.getTime())) return "";
  return `${formatMonthDay(calendarDate(at, timeZone))}, ${formatClockTime(at, timeZone)}`;
}
