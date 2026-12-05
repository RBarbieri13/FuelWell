import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

const IOS_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 FuelWell-iOS-App";
const SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const run = (path: string, userAgent: string) =>
  proxy(new NextRequest(`https://fuelwell.test${path}`, { headers: { "user-agent": userAgent } }));

describe("iPhone app never shows the marketing site", () => {
  it.each(["/", "/features", "/about", "/founders-100", "/v2"])("redirects %s to the app", async (path) => {
    const response = await run(`${path}?utm=x`, IOS_UA);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://fuelwell.test/app/dashboard");
  });

  it.each(["/privacy", "/terms", "/support"])("keeps %s reachable", async (path) => {
    const response = await run(path, IOS_UA);
    expect(response.headers.get("location")).toBeNull();
  });

  it("leaves the website alone in a normal browser", async () => {
    const response = await run("/", SAFARI_UA);
    expect(response.headers.get("location")).toBeNull();
  });
});
