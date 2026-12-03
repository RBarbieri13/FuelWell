import { readBoundedJson } from "@/lib/bounded-json";
import { removeCoachObjects } from "@/app/api/account/objects";
import { createServiceClient } from "@/lib/supabase/service";
import { z } from "zod";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";
import { hasSupabaseConfig } from "@/lib/preview-session";
import {
  accountCacheHeaders,
  clearDeleteChallengeCookie,
  createDeleteChallenge,
  createJsonError,
  deleteChallengeCookieName,
  hashDeleteChallengeNonce,
  readDeleteChallengeFromCookieHeader,
  serializeSetCookie,
} from "@/app/api/account/shared";

const deleteSchema = z.object({
  confirmation: z.string().trim().min(1).max(200),
});

export async function POST() {
  if (!hasSupabaseConfig()) {
    return createJsonError("Supabase is not configured for account deletion.", 503);
  }

  const identity = await readApiIdentity();
  if (identity.status === "unavailable") return identityUnavailable();
  if (identity.status === "signed-out") {
    return createJsonError("Authentication required.", 401);
  }
  const { user } = identity;

  const challenge = createDeleteChallenge(user);
  if (!challenge) {
    return createJsonError("Account deletion confirmation is not configured.", 503);
  }

  return Response.json(
    {
      signedIn: true,
      confirmationPhrase: challenge.phrase,
      expiresAt: challenge.expiresAt,
    },
    {
      status: 200,
      headers: {
        ...accountCacheHeaders(),
        "Set-Cookie": serializeSetCookie(deleteChallengeCookieName(), challenge.cookieValue, {
          maxAge: 10 * 60,
        }),
      },
    },
  );
}

export async function DELETE(request: Request) {
  if (!hasSupabaseConfig()) {
    return createJsonError("Supabase is not configured for account deletion.", 503);
  }

  const identity = await readApiIdentity();
  if (identity.status === "unavailable") return identityUnavailable();
  if (identity.status === "signed-out") {
    return createJsonError("Authentication required.", 401);
  }
  const { supabase, user } = identity;

  const parsed = deleteSchema.safeParse(await readBoundedJson(request, 4 * 1024).catch(() => null));
  if (!parsed.success) {
    return createJsonError("Invalid account deletion confirmation.", 400);
  }

  const challenge = readDeleteChallengeFromCookieHeader(request.headers.get("cookie"));
  const clearCookieHeader = { "Set-Cookie": clearDeleteChallengeCookie() };

  if (!challenge || challenge.userId !== user.id) {
    return createJsonError("Start a fresh account deletion confirmation first.", 400, clearCookieHeader);
  }

  if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
    return createJsonError("This delete confirmation expired. Request a new one.", 410, clearCookieHeader);
  }

  if (parsed.data.confirmation.trim().toLowerCase() !== challenge.phrase.toLowerCase()) {
    return createJsonError("Type the exact confirmation phrase to delete this account.", 400);
  }

  const nonceHash = hashDeleteChallengeNonce(challenge.nonce);
  const { error: consumeError } = await supabase.from("account_delete_confirmation_uses").insert({
    nonce_hash: nonceHash,
    user_id: user.id,
    expires_at: challenge.expiresAt,
  });
  if (consumeError) {
    const replayed = consumeError.code === "23505";
    return createJsonError(
      replayed
        ? "This delete confirmation was already used. Request a new one."
        : "Account deletion confirmation could not be recorded. Request a new one.",
      replayed ? 409 : 503,
      clearCookieHeader,
    );
  }

  try {
    const service = createServiceClient();
    await removeCoachObjects(supabase, user.id);
    const { data, error } = await service.rpc("finish_confirmed_account_deletion", {
      account_id: user.id, confirmation_hash: nonceHash,
    });
    if (error || data !== true) throw new Error("Deletion was not confirmed.");
  } catch {
    return createJsonError("Account deletion did not finish. Start a fresh confirmation to retry.", 503, clearCookieHeader);
  }

  return Response.json(
    { signedIn: true, deleted: true, deletedUserId: user.id },
    {
      status: 200,
      headers: {
        ...accountCacheHeaders(),
        ...clearCookieHeader,
      },
    },
  );
}
