"use client";

import { Logo } from "@/components/ui/logo";
import { UserMenu, type UserMenuSession } from "@/components/layout/user-menu";
import { SessionModeTag } from "@/components/layout/session-mode-tag";

export function MobileHeader({ session = "anonymous" }: { session?: UserMenuSession }) {
  return (
    // The shell runs with viewport-fit=cover and a translucent status bar, so
    // the header owns the top inset — without it the logo sits under the clock.
    // The left/right insets matter in landscape, where the notch eats the
    // corner the logo and the avatar button live in.
    <header
      data-fw-mobile-header=""
      className="sticky top-0 z-40 bg-page pb-1.5 pl-[max(env(safe-area-inset-left),1rem)] pr-[max(env(safe-area-inset-right),1rem)] pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] md:hidden"
    >
      <div className="flex min-h-11 items-center justify-between gap-2">
        <Logo href="/app/dashboard" className="h-6.5 w-28.5" />
        <UserMenu session={session} />
      </div>
      <SessionModeTag session={session} testId="session-mode-label-mobile" className="mt-1" />
    </header>
  );
}
