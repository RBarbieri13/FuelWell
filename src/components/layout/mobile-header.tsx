"use client";

import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { UserMenu, type UserMenuSession } from "@/components/layout/user-menu";
import { SessionModeTag } from "@/components/layout/session-mode-tag";
import { isNavHiddenRoute } from "@/components/layout/nav-visibility";

export function MobileHeader({ session = "anonymous" }: { session?: UserMenuSession }) {
  const pathname = usePathname();
  // Setup draws its own header with the only way out (SHL-04).
  if (isNavHiddenRoute(pathname)) return null;
  return (
    // The shell runs with viewport-fit=cover and a translucent status bar, so
    // the header owns the top inset — without it the logo sits under the clock.
    // The left/right insets matter in landscape, where the notch eats the
    // corner the logo and the avatar button live in.
    <header
      data-fw-mobile-header=""
      className="sticky top-0 z-40 bg-page pb-1.5 pl-[max(env(safe-area-inset-left),1rem)] pr-[max(env(safe-area-inset-right),1rem)] pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] md:hidden"
    >
      <div className="flex min-h-11 items-center gap-1">
        <Logo href="/app/dashboard" size="sm" />
        <span aria-hidden="true" className="min-w-0 flex-1" />
        <SessionModeTag session={session} testId="session-mode-label-mobile" />
        <UserMenu session={session} />
      </div>
    </header>
  );
}
