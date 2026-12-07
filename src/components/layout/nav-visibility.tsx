"use client";

import { usePathname } from "next/navigation";

/**
 * Routes that draw no app navigation (phone tab bar, desktop rail): setup
 * (SHL-04). A page outside this list hides the navigation by rendering
 * <HideAppNav /> instead of editing it.
 */
export const NAV_HIDDEN_ROUTES: readonly RegExp[] = [/^\/app\/onboarding(?:\/|$)/];

/**
 * Routes that drop only the phone tab bar. A live workout session (WKT-02)
 * needs the whole phone screen, while its desktop layout keeps the rail.
 */
export const TAB_BAR_HIDDEN_ROUTES: readonly RegExp[] = [/^\/app\/workouts\/[^/]+\/live(?:\/|$)/];

export const HIDE_NAV_ATTRIBUTE = "data-fw-hide-nav";
export const HIDE_TAB_BAR_ATTRIBUTE = "data-fw-hide-tabbar";

export function isNavHiddenRoute(pathname: string | null | undefined) {
  if (!pathname) return false;
  return NAV_HIDDEN_ROUTES.some((pattern) => pattern.test(pathname));
}

export function isTabBarHiddenRoute(pathname: string | null | undefined) {
  if (!pathname) return false;
  return isNavHiddenRoute(pathname) || TAB_BAR_HIDDEN_ROUTES.some((pattern) => pattern.test(pathname));
}

/**
 * Hides the tab bar and rail while it is mounted, and drops the shell's
 * bottom clearance to the safe area. The shell reads it with CSS :has(), so
 * it works from a server component and needs no provider.
 */
export function HideAppNav() {
  return <span {...{ [HIDE_NAV_ATTRIBUTE]: "" }} hidden />;
}

/** The shell's own flag for NAV_HIDDEN_ROUTES. */
export function NavRouteFlag() {
  const pathname = usePathname();
  if (isNavHiddenRoute(pathname)) return <HideAppNav />;
  if (isTabBarHiddenRoute(pathname)) return <span {...{ [HIDE_TAB_BAR_ATTRIBUTE]: "" }} hidden />;
  return null;
}
