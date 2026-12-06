"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Logo } from "@/components/ui/logo";
import { UserMenu, type UserMenuSession } from "@/components/layout/user-menu";
import { SessionModeTag } from "@/components/layout/session-mode-tag";
import { isNavHiddenRoute } from "@/components/layout/nav-visibility";
import { QuickLogMenuButton } from "@/components/layout/quick-log-menu";
import { TopBarSearch } from "@/components/layout/top-bar-search";
import { calendarDate, deviceTimeZone, observeCalendarDay } from "@/lib/calendar-day";

function readToday() {
  return calendarDate(new Date(), deviceTimeZone());
}

// The device's calendar day, client only: the server cannot know the
// user's zone, so the date renders after hydration and rolls at midnight.
function useToday() {
  return useSyncExternalStore(observeCalendarDay, readToday, () => null);
}

function TodayLabel() {
  const today = useToday();
  if (!today) return null;
  const date = new Date(`${today}T12:00:00`);
  return (
    <p className="hidden shrink-0 whitespace-nowrap text-sm font-bold text-ink lg:block">
      {date.toLocaleDateString("en-US", { weekday: "long" })},{" "}
      <span className="font-normal text-ink-muted">
        {date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
      </span>
    </p>
  );
}

// Desktop top bar (README 10, SHL-11): logo, search, today's date, the
// sample-mode label, Quick log and the account menu. The label keeps its
// sidebar test id so the preview-mode spec still finds it at 1280.
export function TopBar({ session = "anonymous" }: { session?: UserMenuSession }) {
  const pathname = usePathname();
  // Setup draws its own header with the only way out (SHL-04).
  if (isNavHiddenRoute(pathname)) return null;
  return (
    <header className="relative z-40 hidden h-18 shrink-0 items-center gap-3 border-b border-hairline bg-page pl-9 pr-7 md:flex">
      <Logo href="/app/dashboard" size="md" />
      <div className="ml-6 flex min-w-0 flex-1 items-center gap-3">
        <TopBarSearch />
        <span aria-hidden="true" className="hidden flex-1 lg:block" />
        <TodayLabel />
        <SessionModeTag
          session={session}
          testId="session-mode-label-sidebar-compact"
          className="hidden md:inline-flex xl:hidden"
        />
        <SessionModeTag
          session={session}
          testId="session-mode-label-sidebar"
          variant="full"
          className="hidden shrink-0 xl:block"
        />
      </div>
      <QuickLogMenuButton />
      <UserMenu session={session} />
    </header>
  );
}
