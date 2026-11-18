import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendFoundersWelcomeEmail } from "@/lib/email";
import { getSupabaseMarketingClient } from "@/lib/supabase-marketing";

type SignupSource = "signup" | "founders-100";

const signupBody = z.object({
  email: z.string().trim().toLowerCase().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
  name: z.string().nullish(),
  firstName: z.string().nullish(),
  lastName: z.string().nullish(),
  source: z.string().nullish(),
});

function normalizeSource(source: string | undefined | null): SignupSource {
  return source === "founders-100" ? "founders-100" : "signup";
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = signupBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "A valid email and signup details are required." }, { status: 400 });
  }
  const { name, firstName, lastName, email: trimmedEmail, source } = parsed.data;

  const trimmedFirstName = firstName?.trim() || null;
  const trimmedLastName = lastName?.trim() || null;
  const trimmedName =
    name?.trim() ||
    [trimmedFirstName, trimmedLastName].filter(Boolean).join(" ") ||
    null;
  const normalizedSource = normalizeSource(source);
  const supabase = getSupabaseMarketingClient();

  const { error: signupError } = await supabase
    .from("signups")
    .insert({
      email: trimmedEmail,
      name: trimmedName,
      tier: "pro",
      billing_period: "monthly",
      source_page: normalizedSource,
    });

  if (signupError && signupError.code !== "23505") {
    console.error("Supabase marketing_signups upsert error:", signupError);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }

  if (normalizedSource === "founders-100") {
    const { error: foundersError } = await supabase
      .from("founders_100")
      .insert({
        email: trimmedEmail,
        name: trimmedName,
        tier: "pro",
        billing_period: "monthly",
      });

    // Only the request that claimed this email should send the welcome message.
    if (foundersError?.code === "23505") {
      return NextResponse.json({ success: true });
    }

    if (foundersError) {
      console.error("Supabase founders_100 upsert error:", foundersError);
      return NextResponse.json(
        { error: "Something went wrong. Please try again." },
        { status: 500 },
      );
    }

    try {
      await sendFoundersWelcomeEmail({ email: trimmedEmail });
    } catch (emailError) {
      console.error("Failed to send Founders 100 welcome email:", emailError);
    }
  }

  return NextResponse.json({ success: true });
}
