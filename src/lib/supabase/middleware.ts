import { safeNativeAuthNextPath } from "@/components/auth/native-oauth-bridge";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabaseConfig, isPreviewHost } from "@/lib/preview-session";

export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAppRoute = pathname === "/app" || pathname.startsWith("/app/");
  const showCallbackError = pathname === "/login" && ["auth_failed", "recovery_failed"].includes(request.nextUrl.searchParams.get("error") ?? "");
  const isAuthForm = !showCallbackError && ["/login", "/signup"].includes(pathname);
  const isPreview = isPreviewHost(request.headers.get("host"));

  if (!hasSupabaseConfig()) {
    if (isPreview) return NextResponse.next({ request });
    return new NextResponse("Supabase configuration is required.", {
      status: 503,
    });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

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
