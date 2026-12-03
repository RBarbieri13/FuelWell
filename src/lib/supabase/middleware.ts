import { safeNativeAuthNextPath } from "@/components/auth/native-oauth-bridge";
import { createServerClient, isChunkLike, stringFromBase64URL } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { IDENTITY_UNAVAILABLE_HEADER, IDENTITY_UNAVAILABLE_SIGN_IN, identityUnavailable, lookUpIdentity } from "@/lib/api-identity";
import { hasSupabaseConfig, isPreviewHost } from "@/lib/preview-session";

type CookieWrite = Parameters<NextResponse["cookies"]["set"]>[2];

// API routes that read no identity, so an auth outage does not take them down.
// tests/unit/dat-09-01-identity-free.test.ts fails if a route listed here can
// reach an identity read.
export const IDENTITY_FREE_API_PATHS: ReadonlySet<string> = new Set([
  "/api/signup",
  "/api/launch-preflight",
  "/api/coach/provider-health",
  "/api/food/barcode",
  "/api/restaurants/nearby",
]);

// Every page under the auth layout: where a visitor signs in again.
const SIGN_IN_PAGES = new Set(["/login", "/signup", "/forgot-password", "/native-auth/callback"]);

// auth-js retries a refresh that fails with 502, 503, 504 or a network error
// for up to 30 seconds, and during an outage every request with an expired
// token would wait that long. A failure of that kind that arrives after this
// long is handed to the library as one it does not retry.
const REFRESH_RETRY_BUDGET_MS = 1000;

// Mirrors how @supabase/ssr reads the stored session: one cookie, or numbered chunks.
function sessionCookieDecodes(request: NextRequest, storageKey: string) {
  const value = (name: string) => request.cookies.get(name)?.value ?? "";
  let stored = value(storageKey);
  for (let index = 0; !value(storageKey) && value(`${storageKey}.${index}`); index += 1) {
    stored += value(`${storageKey}.${index}`);
  }
  if (!stored.startsWith("base64-")) return true;
  try {
    stringFromBase64URL(stored.slice("base64-".length));
    return true;
  } catch {
    return false;
  }
}

export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAppRoute = pathname === "/app" || pathname.startsWith("/app/");
  const isApiRoute = pathname === "/api" || pathname.startsWith("/api/");
  const showCallbackError = pathname === "/login" && ["auth_failed", "recovery_failed"].includes(request.nextUrl.searchParams.get("error") ?? "");
  const isAuthForm = !showCallbackError && ["/login", "/signup"].includes(pathname);
  const isPreview = isPreviewHost(request.headers.get("host"));
  const isSignInPage = SIGN_IN_PAGES.has(pathname);
  const needsNoIdentity = isSignInPage || IDENTITY_FREE_API_PATHS.has(pathname);

  if (!hasSupabaseConfig()) {
    if (isPreview) return NextResponse.next({ request });
    return new NextResponse("Supabase configuration is required.", {
      status: 503,
    });
  }

  // Only the proxy may say that identity is unavailable.
  request.headers.delete(IDENTITY_UNAVAILABLE_HEADER);

  // auth-js writes cookies before getUser returns, and it removes the stored
  // session when a token refresh fails for any reason it does not retry,
  // HTTP 500 and 429 included. The writes wait here until the lookup has been
  // classified, so an outage cannot sign anyone out.
  const pendingCookies: { name: string; value: string; options?: CookieWrite }[] = [];
  const lookupStarted = Date.now();
  // Only failures are cut short. A refresh that succeeds late has rotated the
  // refresh token, so its answer always reaches the library.
  const giveUp = () => Date.now() - lookupStarted >= REFRESH_RETRY_BUDGET_MS
    ? Response.json({ message: "The auth server did not answer in time." }, { status: 500 })
    : null;
  const boundedFetch: typeof fetch = async (input, init) => {
    let response: Response;
    try {
      response = await fetch(input, init);
    } catch (error) {
      const final = giveUp();
      if (final) return final;
      throw error;
    }
    return [502, 503, 504].includes(response.status) ? giveUp() ?? response : response;
  };
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          pendingCookies.push(...cookiesToSet);
        },
      },
      global: { fetch: boundedFetch },
    }
  );

  const storageKey = (supabase.auth as unknown as { storageKey?: unknown }).storageKey;
  const expireSessionCookies = () => {
    if (typeof storageKey !== "string") return;
    const pending = new Set(pendingCookies.map(({ name }) => name));
    for (const { name } of request.cookies.getAll()) {
      if (isChunkLike(name, storageKey) && !pending.has(name)) {
        request.cookies.delete(name);
        pendingCookies.push({ name, value: "", options: { path: "/", maxAge: 0 } });
      }
    }
  };
  // A session cookie that cannot be decoded makes auth-js throw on every
  // request, and reject a promise nobody awaits. It can never verify, so it is
  // dropped here, before the first await lets the client read it.
  if (typeof storageKey === "string" && !sessionCookieDecodes(request, storageKey)) expireSessionCookies();

  const identity = await lookUpIdentity(supabase);
  const user = identity.status === "authenticated" ? identity.user : null;
  const removesSession = pendingCookies.length > 0 && pendingCookies.every(({ value }) => value === "");
  // auth-js clears the session itself only after a rejected refresh or a
  // missing session. A token the auth server refuses on lookup would otherwise
  // be sent again, and refused again, on every request.
  if (identity.status === "signed-out") expireSessionCookies();

  // The forwarded request always reflects the writes. After a failed refresh
  // that hides the session from code behind the proxy, which would otherwise
  // repeat the refresh and clear the cookie in its own response.
  pendingCookies.forEach(({ name, value }) => request.cookies.set(name, value));
  if (identity.status === "unavailable") {
    // These requests go on without the unverified session. It is hidden from
    // the code behind the proxy only: the browser keeps its cookie.
    if (needsNoIdentity && typeof storageKey === "string") {
      for (const { name } of request.cookies.getAll()) {
        if (isChunkLike(name, storageKey)) request.cookies.delete(name);
      }
    }
    if (!isApiRoute) request.headers.set(IDENTITY_UNAVAILABLE_HEADER, isSignInPage ? IDENTITY_UNAVAILABLE_SIGN_IN : "1");
  }

  const unavailable = identity.status === "unavailable" && isApiRoute && !needsNoIdentity ? identityUnavailable() : null;
  const supabaseResponse = unavailable
    ? new NextResponse(unavailable.body, unavailable)
    : NextResponse.next({ request });
  // A refresh that succeeded before the lookup failed rotated the refresh
  // token, so those writes still go out. Only a bare removal is held back.
  if (!(identity.status === "unavailable" && removesSession)) {
    pendingCookies.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
  }
  if (identity.status === "unavailable") return supabaseResponse;

  if ((!user && isAppRoute && !isPreview) || (user && isAuthForm)) {
    const destination = user
      ? safeNativeAuthNextPath(pathname === "/login" ? request.nextUrl.searchParams.get("redirect") : null)
      : "/login";
    const url = new URL(destination, request.url);
    if (!user) url.searchParams.set("redirect", pathname + search);
    const response = NextResponse.redirect(url);
    for (const cookie of supabaseResponse.cookies.getAll()) response.cookies.set(cookie);
    return response;
  }

  return supabaseResponse;
}
