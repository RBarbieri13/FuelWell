"use client";

import { usePathname } from "next/navigation";

/**
 * Routes that draw no app navigation (phone tab bar, desktop rail): setup
 * (SHL-04) and a live workout session (WKT-02). A page outside this list
 * hides the navigation by rendering <HideAppNav /> instead of editing it.
 */
export const NAV_HIDDEN_ROUTES: readonly RegExp[] = [
  /^\/app\/onboarding(?:\/|$)/,
  /^\/app\/workouts\/[^/]+\/live(?:\/|$)/,
];

export const HIDE_NAV_ATTRIBUTE = "data-fw-hide-nav";

export function isNavHiddenRoute(pathname: string | null | undefined) {
  if (!pathname) return false;
  return NAV_HIDDEN_ROUTES.some((pattern) => pattern.test(pathname));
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
  return isNavHiddenRoute(pathname) ? <HideAppNav /> : null;
}
