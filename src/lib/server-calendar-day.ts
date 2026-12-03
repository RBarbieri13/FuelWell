import { cookies } from "next/headers";
import { calendarDate } from "@/lib/calendar-day";

export async function serverCalendarDay() {
  const cookie = (await cookies()).get("fuelwell-time-zone")?.value;
  let timeZone = "UTC";
  if (cookie) {
    try { timeZone = new Intl.DateTimeFormat("en", { timeZone: cookie }).resolvedOptions().timeZone; }
    catch { /* Unknown zones use the same UTC default as older clients. */ }
  }
  return { date: calendarDate(new Date(), timeZone), timeZone };
}
