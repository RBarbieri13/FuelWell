import type { Viewport } from "next";
import { CalendarDaySync } from "@/components/calendar-day-sync";
import { getPreviewDay, hasSupabaseConfig } from "@/lib/preview-session";
import { serverPreviewKind } from "@/lib/server-preview-kind";
import { PreviewKindServerProvider } from "@/lib/preview-user-kind";
import { resolveAppIdentity } from "@/lib/app-identity";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { MobileHeader } from "@/components/layout/mobile-header";
import { TopBar } from "@/components/layout/top-bar";
import { NavRouteFlag } from "@/components/layout/nav-visibility";
import { ShellIdentityProvider, type ShellIdentity } from "@/components/layout/shell-identity";
import { IdentityStoreBoundary } from "@/components/auth/identity-store-boundary";
import { GoalContextSync } from "@/lib/goal-context-sync";
import { PreferencesSync } from "@/lib/preferences-sync";

// Matches the flat product page, so the translucent iOS status bar and the
// Android browser chrome blend into the app instead of framing it.
export const viewport: Viewport = { themeColor: "#f1f6f3" };

type AppIdentity = Awaited<ReturnType<typeof resolveAppIdentity>>;

// The avatar and account sheet only need a name and an email. A failed name
// read falls back to the sign-in metadata and then to initials from the email,
// never to an error page.
async function readShellIdentity(identity: AppIdentity): Promise<ShellIdentity> {
  if (identity.mode !== "authenticated") {
    const { user } = getPreviewDay(await serverPreviewKind(identity.mode));
    return { name: user.displayName, email: user.email };
  }
  const { supabase, user } = identity;
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const metadataName = [metadata.full_name, metadata.name].find((value) => typeof value === "string") as string | undefined;
  try {
    const { data } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
    const stored = typeof data?.display_name === "string" ? data.display_name.trim() : "";
    return { name: stored || metadataName || "", email: user.email ?? "" };
  } catch {
    return { name: metadataName ?? "", email: user.email ?? "" };
  }
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const identity = await resolveAppIdentity();
  const userId = identity.mode === "authenticated" ? identity.user.id : null;
  const shellIdentity = await readShellIdentity(identity);

  return (
    <IdentityStoreBoundary
      key={userId ?? "preview"}
      initialUserId={userId}
      preview={identity.mode === "preview"}
      observeAuth={hasSupabaseConfig()}
    >
      <ShellIdentityProvider identity={shellIdentity}>
      <PreviewKindServerProvider newPreviewUser={(await serverPreviewKind(identity.mode)) === "new-user"}>
      <div className="fw-shell flex h-dvh overflow-hidden bg-page">
        <NavRouteFlag />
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
              // --fw-main-pad-bottom is read by pages whose sticky bars do
              // offset maths against it (onboarding). Phone: clears the tab
              // bar and its raised Quick log disc. Coach is an h-full column
              // whose composer sits at the bottom of main, so it gets no extra
              // air. Desktop: the inline padding caps content at 1280px
              // (README 10) without a wrapper that would break h-full pages.
              // scrollbar-gutter keeps the content column from shifting
              // sideways the moment a page grows past one viewport. relative
              // keeps sr-only and absolute children inside the scroller; without
              // it they grew <html>, and scrollIntoView then scrolled the page
              // and hid the header.
              "relative flex-1 overflow-y-auto overscroll-y-contain [--fw-main-pad-bottom:calc(var(--fw-nav-clearance)+1rem)] pb-(--fw-main-pad-bottom) has-[.fw-coach-page]:[--fw-main-pad-bottom:var(--fw-nav-clearance)] md:px-[max(0px,calc((100%_-_80rem)/2))] md:[--fw-main-pad-bottom:2.5rem] md:has-[.fw-coach-page]:[--fw-main-pad-bottom:0px] md:[scrollbar-gutter:stable]"
            }
            // The headers sit above main, not over it, so anchor jumps and
            // scrollIntoView need only a little air.
            style={{ scrollPaddingTop: "0.75rem" }}
          >
            {children}
          </main>
          <MobileNav />
        </div>
      </div>
      </PreviewKindServerProvider>
      </ShellIdentityProvider>
    </IdentityStoreBoundary>
  );
}
