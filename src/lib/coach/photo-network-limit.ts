import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { createCoachServiceClient } from "./service-client";
import { MeteringError } from "./paid-usage";

export async function checkPhotoNetworkLimit(headers: Headers, userId: string) {
  // The deployment's ingress must overwrite this header with a single client address.
  const header = process.env.PHOTO_CLIENT_IP_HEADER?.trim();
  const key = process.env.PHOTO_RATE_LIMIT_SECRET?.trim();
  const address = header ? headers.get(header)?.trim() : null;
  if (!address || !key || !isIP(address)) throw new MeteringError("unavailable");
  const canonical = isIP(address) === 6 ? new URL("http://[" + address + "]").hostname : address;
  const digest = createHmac("sha256", key).update(canonical).digest("hex");
  const { data, error } = await createCoachServiceClient().rpc("coach_check_photo_network", {
    p_user: userId, p_network: digest,
  });
  if (error || data !== "allowed") {
    throw new MeteringError(!error && data === "rate" ? "rate" : !error && data === "ineligible" ? "ineligible" : "unavailable");
  }
}
