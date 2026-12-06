/**
 * A copy of the device's preview user kind, so a server frame can leave the
 * sample out for a new preview user (DECISIONS, data-truth pass). It only
 * selects sample display in preview mode: it is never identity, and a
 * signed-in member's pages never read it.
 */
export const PREVIEW_KIND_COOKIE = "fuelwell-preview-kind";

export type PreviewKind = "new-user" | "sample";

/** Null outside preview mode, whatever the cookie says. */
export function previewKindFor(mode: string, cookieValue: string | undefined | null): PreviewKind | null {
  if (mode !== "preview") return null;
  return cookieValue === "new-user" ? "new-user" : "sample";
}

/** Reads the value from a Cookie header or `document.cookie`. */
export function previewKindCookieValue(header: string | null | undefined): string | null {
  return header?.split(/;\s*/).find((cookie) => cookie.startsWith(`${PREVIEW_KIND_COOKIE}=`))?.split("=")[1] ?? null;
}

function readCookie(): string | null {
  return previewKindCookieValue(document.cookie);
}

/** Sets or clears the cookie to match the device value; a no-op when they already agree. */
export function writePreviewKindCookie(kind: string | null) {
  if (typeof document === "undefined") return;
  const newUser = kind === "new-user";
  if ((readCookie() === "new-user") === newUser) return;
  document.cookie = newUser
    ? `${PREVIEW_KIND_COOKIE}=new-user; Path=/; Max-Age=31536000; SameSite=Lax`
    : `${PREVIEW_KIND_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}
