"use client";

import { useSyncExternalStore } from "react";
import { localIsoDate } from "@/components/progress/sample-history";

// The day and hour come from the device clock, which the server cannot know.
// The server snapshot renders the server's day at midday; the client snapshot
// replaces it straight after hydration instead of mismatching.
function subscribeClock(onChange: () => void) {
  const timer = setInterval(onChange, 60_000);
  return () => clearInterval(timer);
}

export function useDeviceClock(serverToday: string) {
  const value = useSyncExternalStore(
    subscribeClock,
    () => `${localIsoDate()}|${new Date().getHours()}`,
    () => `${serverToday}|12`
  );
  const [today, hour] = value.split("|");
  return { today, hour: Number(hour) };
}
