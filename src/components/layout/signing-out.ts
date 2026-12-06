/**
 * Which account is signing out on this tab, if any. Sign-out clears the
 * account's device keys before the redirect; a screen that saves on every
 * state change (the live workout) reads this so it cannot write a key back
 * in that gap. The next mount of the app shell ends it, so a later sign-in
 * on the same tab saves normally.
 */
let signingOutScope: string | null = null;

export function beginSignOut(scope: string) {
  signingOutScope = scope;
}

export function endSignOut() {
  signingOutScope = null;
}

export function isSigningOut(scope: string | null) {
  return scope !== null && scope === signingOutScope;
}
