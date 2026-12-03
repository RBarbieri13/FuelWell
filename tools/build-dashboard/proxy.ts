import { NextResponse, type NextRequest } from "next/server";
import { dashboardAuthorized } from "./lib/access";

export function proxy(req: NextRequest) {
  if (dashboardAuthorized(req.headers.get("authorization"))) {
    return NextResponse.next();
  }
  return new NextResponse("Authentication required.", {
    status: 401,
    headers: {
      "Cache-Control": "private, no-store",
      "WWW-Authenticate": 'Basic realm="FuelWell Build Status", charset="UTF-8"',
    },
  });
}
