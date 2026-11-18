import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const publicPages = new Set([
  "/", "/about", "/contact", "/features", "/founders-100", "/founders-100/signup",
  "/privacy", "/support", "/terms", "/v2", "/v2/about", "/v2/features", "/v2/founders-100",
]);

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/.well-known/fuelwell-release") return NextResponse.next();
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
