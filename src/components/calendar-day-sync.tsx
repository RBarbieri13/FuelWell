"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { deviceTimeZone, observeCalendarDay } from "@/lib/calendar-day";

export function CalendarDaySync() {
  const router = useRouter();
  useEffect(() => {
    function synchronize(rollover: boolean) {
      const zone = deviceTimeZone();
      const stored = document.cookie.split("; ").find((cookie) => cookie.startsWith("fuelwell-time-zone="))?.split("=")[1];
      if (stored !== zone) document.cookie = `fuelwell-time-zone=${zone}; Path=/; Max-Age=31536000; SameSite=Lax`;
      if (rollover || (stored ?? "UTC") !== zone) router.refresh();
    }
    synchronize(false);
    return observeCalendarDay(() => synchronize(true));
  }, [router]);
  return null;
}
