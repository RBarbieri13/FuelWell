import type { DayCompleteness } from "@/lib/nutrition-day";

const DAY_MS = 86_400_000;
const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** How far back the week strip lets you go. */
export const HISTORY_DAYS = 365;

function toUtc(date: string) {
  return Date.parse(`${date}T00:00:00Z`);
}

function fromUtc(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number) {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

export function daysBetween(from: string, to: string) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function weekdayShort(date: string) {
  return SHORT[new Date(toUtc(date)).getUTCDay()];
}

export function weekdayLong(date: string) {
  return LONG[new Date(toUtc(date)).getUTCDay()];
}

/**
 * The `?date=` value a page was opened with, or today. A malformed date, a
 * future date or one past the history window all fall back to today.
 */
export function parseDayParam(value: unknown, today: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return today;
  if (Number.isNaN(toUtc(raw)) || fromUtc(toUtc(raw)) !== raw) return today;
  const back = daysBetween(raw, today);
  if (back < 0 || back > HISTORY_DAYS) return today;
  return raw;
}

/**
 * True when the page was opened with a `?date=` that does not name a past day
 * in the window (empty, malformed, future, too old, or today itself). The
 * page then redirects to its clean URL for today, so a bad date never stays
 * in the address bar.
 */
export function dayParamNeedsCleanUrl(value: unknown, today: string): boolean {
  return value !== undefined && parseDayParam(value, today) === today;
}

/** Monday to Sunday around the given day. */
export function weekOf(date: string): string[] {
  const offset = (new Date(toUtc(date)).getUTCDay() + 6) % 7;
  const monday = addDays(date, -offset);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** "30 Nov to 6 Dec". */
export function weekRangeLabel(week: string[]) {
  const label = (date: string) => {
    const d = new Date(toUtc(date));
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  };
  return `${label(week[0])} to ${label(week[week.length - 1])}`;
}

export type WeekDay = {
  date: string;
  weekday: string;
  dayOfMonth: number;
  isToday: boolean;
  isFuture: boolean;
  status: DayCompleteness;
};

export type WeekView = {
  selected: string;
  today: string;
  isToday: boolean;
  rangeLabel: string;
  days: WeekDay[];
  /** Same weekday a week earlier, or null past the history window. */
  previous: string | null;
  /** Same weekday a week later, capped at today; null in the current week. */
  next: string | null;
};

export function buildWeekView(
  selected: string,
  today: string,
  statusFor: (date: string) => DayCompleteness
): WeekView {
  const week = weekOf(selected);
  const previous = addDays(selected, -7);
  const later = addDays(selected, 7);
  const inCurrentWeek = week.includes(today);
  return {
    selected,
    today,
    isToday: selected === today,
    rangeLabel: weekRangeLabel(week),
    days: week.map((date) => ({
      date,
      weekday: weekdayShort(date),
      dayOfMonth: new Date(toUtc(date)).getUTCDate(),
      isToday: date === today,
      isFuture: daysBetween(today, date) > 0,
      status: daysBetween(today, date) > 0 ? "none" : statusFor(date),
    })),
    previous: daysBetween(previous, today) <= HISTORY_DAYS ? previous : null,
    next: inCurrentWeek ? null : daysBetween(today, later) > 0 ? today : later,
  };
}

/** The URL for one day of a page. Today has no parameter, so the plain route stays canonical. */
export function dayHref(path: string, date: string, today: string) {
  return date === today ? path : `${path}?date=${date}`;
}
