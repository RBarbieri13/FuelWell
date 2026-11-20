import { timingSafeEqual } from "node:crypto";

export function dashboardAuthorized(header: string | null): boolean {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password || !header?.startsWith("Basic ")) return false;
  const user = process.env.DASHBOARD_USER || "fuelwell";
  const expected = Buffer.from(`${user}:${password}`, "utf8");
  const provided = Buffer.from(header.slice(6), "base64");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
