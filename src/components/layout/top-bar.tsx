"use client";

import { Logo } from "@/components/ui/logo";
import { UserMenu, type UserMenuSession } from "@/components/layout/user-menu";
import { SessionModeTag } from "@/components/layout/session-mode-tag";

// Desktop top bar (README 10): the logo and the sample-mode label moved here
// from the old wide sidebar. The label keeps its sidebar test id so the
// preview-mode spec still finds it at 1280.
export function TopBar({ session = "anonymous" }: { session?: UserMenuSession }) {
  return (
    <header className="hidden h-18 shrink-0 items-center gap-4 border-b border-hairline bg-page px-9 md:flex">
      <Logo href="/app/dashboard" className="h-7.5 w-33" />
      <div className="ml-auto flex min-w-0 items-center gap-3">
        <SessionModeTag
          session={session}
          testId="session-mode-label-sidebar"
          className="min-w-0 truncate rounded-full"
        />
        <UserMenu session={session} />
      </div>
    </header>
  );
}
