import type { Viewport } from "next";
import { CalendarDaySync } from "@/components/calendar-day-sync";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { resolveAppIdentity } from "@/lib/app-identity";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { MobileHeader } from "@/components/layout/mobile-header";
import { TopBar } from "@/components/layout/top-bar";
import { QuickLogMenu } from "@/components/layout/quick-log-menu";
import { IdentityStoreBoundary } from "@/components/auth/identity-store-boundary";
import { GoalContextSync } from "@/lib/goal-context-sync";
import { PreferencesSync } from "@/lib/preferences-sync";

// Matches the flat product page, so the translucent iOS status bar and the
// Android browser chrome blend into the app instead of framing it.
export const viewport: Viewport = { themeColor: "#f1f6f3" };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const identity = await resolveAppIdentity();
  const userId = identity.mode === "authenticated" ? identity.user.id : null;

  return (
    <IdentityStoreBoundary
      key={userId ?? "preview"}
      initialUserId={userId}
      preview={identity.mode === "preview"}
      observeAuth={hasSupabaseConfig()}
    >
      <div className="flex h-dvh overflow-hidden bg-page">
        <CalendarDaySync />
        <PreferencesSync />
        <GoalContextSync />
        {/* Keyboard users otherwise tab through the whole rail (11 items) on
            every navigation before reaching page content. Invisible until it
            takes focus, then it lands as a normal raised pill. */}
        <a
          href="#fw-main-content"
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:left-4 focus-visible:top-[max(env(safe-area-inset-top),1rem)] focus-visible:z-60 focus-visible:inline-flex focus-visible:min-h-11 focus-visible:items-center focus-visible:rounded-full focus-visible:bg-surface focus-visible:px-5 focus-visible:text-sm focus-visible:font-bold focus-visible:text-primary-800 focus-visible:shadow-e3 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-hairline-strong"
        >
          Skip to content
        </a>
        <Sidebar />
        {/* min-w-0 stops a wide child (tables, chart rows) from forcing the whole
            shell wider than the viewport on 320px devices. */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <MobileHeader session={identity.mode} />
          <TopBar session={identity.mode} />
          <main
            id="fw-main-content"
            className={
              // Phone: 176px (with the home indicator) clears the tab bar and
              // the quick log pill (README 6.5). Coach is an h-full column
              // whose composer sits at the bottom of main, so it only clears
              // the tab bar. Desktop: the inline padding caps content at
              // 1280px (README 10) without a wrapper that would break h-full
              // pages; the bottom padding clears the quick log pill.
              // scrollbar-gutter keeps the content column from shifting
              // sideways the moment a page grows past one viewport. relative
              // keeps sr-only and absolute children inside the scroller; without
              // it they grew <html>, and scrollIntoView then scrolled the page
              // and hid the header.
              "relative flex-1 overflow-y-auto overscroll-y-contain pb-[calc(9rem+env(safe-area-inset-bottom,0px))] has-[.fw-coach-page]:pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:px-[max(0px,calc((100%_-_80rem)/2))] md:pb-24 md:has-[.fw-coach-page]:pb-0 md:[scrollbar-gutter:stable]"
            }
            // The headers sit above main, not over it, so anchor jumps and
            // scrollIntoView need only a little air.
            style={{ scrollPaddingTop: "0.75rem" }}
          >
            {children}
          </main>
          <MobileNav />
          <QuickLogMenu />
        </div>
      </div>
    </IdentityStoreBoundary>
  );
}
