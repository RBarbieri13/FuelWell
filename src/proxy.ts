import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { isIOSShellUserAgent } from "@/lib/ios-shell";

const publicPages = new Set([
  "/", "/about", "/contact", "/features", "/founders-100", "/founders-100/signup",
  "/privacy", "/support", "/terms", "/v2", "/v2/about", "/v2/features", "/v2/founders-100",
]);

// Legal and support pages stay reachable inside the iPhone app; App Review
// expects the privacy policy to be one tap away.
const iosShellAllowedPublicPages = new Set(["/privacy", "/support", "/terms"]);

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/.well-known/fuelwell-release") return NextResponse.next();
  if (
    publicPages.has(request.nextUrl.pathname) &&
    !iosShellAllowedPublicPages.has(request.nextUrl.pathname) &&
    isIOSShellUserAgent(request.headers.get("user-agent"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/app/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if ((request.method === "GET" || request.method === "HEAD") && publicPages.has(request.nextUrl.pathname)) {
    return NextResponse.next();
  }
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
