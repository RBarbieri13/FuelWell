import { exportCoachObjects } from "@/app/api/account/objects";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";
import { hasSupabaseConfig } from "@/lib/preview-session";
import {
  buildAccountExportPayload,
  createExportHeaders,
  createJsonError,
} from "@/app/api/account/shared";

export async function GET() {
  if (!hasSupabaseConfig()) {
    return createJsonError("Supabase is not configured for account export.", 503);
  }

  const identity = await readApiIdentity();
  if (identity.status === "unavailable") return identityUnavailable();
  if (identity.status === "signed-out") {
    return createJsonError("Authentication required.", 401);
  }
  const { supabase, user } = identity;

  try {
    const basePayload = await buildAccountExportPayload(supabase, user);
    const [attachments, extra] = await Promise.all([
      exportCoachObjects(supabase, user.id), supabase.rpc("own_additional_export_records"),
    ]);
    if (extra.error || !extra.data || !Array.isArray(extra.data.coach_workout_drafts)) {
      throw new Error("Additional account records unavailable.");
    }
    const payload = {
      ...basePayload, tables: { ...basePayload.tables, ...extra.data },
      attachments, attachmentLinkLifetimeSeconds: 3600,
    };
    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: createExportHeaders(),
    });
  } catch {
    return createJsonError(
      "The full export could not be prepared. Please try again.",
      500,
    );
  }
}
