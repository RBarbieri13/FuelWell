import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { readBoundedJson } from "@/lib/bounded-json";
import { sendFoundersWelcomeEmail } from "@/lib/email";
import { createServiceClient } from "@/lib/supabase/service";

// One plain address: dot-separated atext local part, hostname labels, alphabetic
// TLD. Unicode letters, marks and digits count as text so internationalised
// addresses still pass. Excludes lists, display names, quotes and consecutive dots.
const EMAIL_SHAPE = /^[\p{L}\p{M}\p{N}!#$%&'*+/=?^_`{|}~-]+(?:\.[\p{L}\p{M}\p{N}!#$%&'*+/=?^_`{|}~-]+)*@(?:[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}-]{0,61}[\p{L}\p{M}\p{N}])?\.)+(?:\p{L}[\p{L}\p{M}]{1,62}|xn--[a-z0-9-]{1,59})$/u;

const signupBody = z.strictObject({
  // NFC first so decomposed and precomposed spellings store and hash as one value.
  email: z.string().trim().normalize("NFC").toLowerCase().max(254).regex(EMAIL_SHAPE)
    .refine(value => value.indexOf("@") <= 64)
    // Invisible marks such as variation selectors would let one address repeat.
    .refine(value => !/\p{Default_Ignorable_Code_Point}/u.test(value))
    // Fullwidth letters, ligatures and similar forms would also repeat an address.
    .refine(value => value === value.normalize("NFKC"))
    .refine(value => !/(?:^|[.@])\p{M}/u.test(value)),
  name: z.string().trim().max(201).nullish(),
  firstName: z.string().trim().max(100).nullish(),
  lastName: z.string().trim().max(100).nullish(),
  source: z.enum(["signup", "founders-100"]).nullish(),
});

function callerAddress(request: Request): string {
  // Only trust the address stamped by the hosting platform. Other deployments
  // share one caller bucket until a trusted ingress is configured.
  const value = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")
    : process.env.FLY_APP_NAME ? request.headers.get("fly-client-ip") : null;
  const address = value?.split(",")[0].trim();
  return address && isIP(address) ? address : "shared";
}

export async function POST(request: Request) {
  // A cross-origin form can send text/plain without a CORS preflight, so the
  // JSON content type is what keeps other sites from creating signups.
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return Response.json({ error: "Requests must be JSON." }, { status: 415 });
  }
  const raw = await readBoundedJson(request, 4096).catch(() => null);
  const parsed = signupBody.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "A valid email and signup details are required." }, { status: 400 });
  }
  const { email, name, firstName, lastName, source } = parsed.data;
  try {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) throw new Error("Missing server configuration");
    const hash = (scope: string, value: string) => createHmac("sha256", secret).update(scope + ":" + value).digest("hex");
    const supabase = createServiceClient();
    const { data, error } = await supabase.rpc("capture_marketing_signup", {
      signup_email: email,
      signup_name: name || [firstName, lastName].filter(Boolean).join(" ") || null,
      signup_source: source ?? "signup",
      caller_hash: hash("caller", callerAddress(request)),
      recipient_hash: hash("recipient", email),
    });
    if (error || typeof data?.limited !== "boolean") throw new Error("Signup capture failed");
    if (data.limited) {
      const retry = 3600 - Math.floor(Date.now() / 1000) % 3600;
      return Response.json({ error: "Too many signup requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retry) } });
    }
    if (data.delivery_id) {
      const deliveryId = String(data.delivery_id);
      let state = "accepted";
      try {
        await sendFoundersWelcomeEmail({ email, deliveryId });
      } catch {
        state = "failed";
      }
      // An unavailable ledger leaves the job pending for operator reconciliation.
      // The signup is already durable; retrying the public form cannot resend.
      try {
        const { error: updateError } = await supabase.from("founders_welcome_deliveries")
          .update({ state, updated_at: new Date().toISOString() }).eq("id", deliveryId);
        if (updateError) console.error("Could not record Founders welcome outcome.");
      } catch {
        console.error("Could not record Founders welcome outcome.");
      }
    }
    return Response.json({ success: true });
  } catch {
    return Response.json({ error: "Signup is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
