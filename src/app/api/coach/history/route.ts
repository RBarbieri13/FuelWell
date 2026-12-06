import { rejectChangedOwner } from "@/lib/request-owner";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";
import { listCoachConversations, loadCoachConversationMessages, loadRecentMessages } from "@/lib/coach/persistence";
import { coachErrorClass } from "@/lib/coach/action-failure";

/**
 * GET /api/coach/history — replay the signed-in user's latest coach
 * conversation from Supabase (RLS-scoped). Preview/signed-out users get
 * { signedIn: false } and the client falls back to localStorage replay.
 * Supports cursor pagination: ?before=<created_at ISO> returns the page of
 * messages older than the cursor; hasMore/nextBefore drive "show earlier".
 */
export async function GET(request: Request) {
  const identity = await readApiIdentity();
  if (identity.status === "unavailable") return identityUnavailable();
  if (identity.status === "signed-out") {
    return Response.json({ signedIn: false, userId: null, conversationId: null, messages: [] });
  }
  const { supabase, user } = identity;

  const url = new URL(request.url);
  // COA-03: the desktop history pane lists past chats and opens one read-only.
  if (url.searchParams.get("conversations") === "1") {
    try {
      return Response.json({ signedIn: true, conversations: await listCoachConversations(supabase, user.id) });
    } catch (error) {
      console.error("coach_history_list_failed", { errorClass: coachErrorClass(error) });
      return Response.json({ error: "Could not load past chats." }, { status: 500 });
    }
  }
  const pastId = url.searchParams.get("conversation");
  if (pastId) {
    if (!/^[0-9a-f-]{36}$/i.test(pastId)) return Response.json({ error: "Unknown chat." }, { status: 404 });
    try {
      const messages = await loadCoachConversationMessages(supabase, user.id, pastId);
      if (!messages) return Response.json({ error: "Unknown chat." }, { status: 404 });
      return Response.json({ signedIn: true, conversationId: pastId, messages, readOnly: true });
    } catch (error) {
      console.error("coach_history_read_failed", { errorClass: coachErrorClass(error) });
      return Response.json({ error: "Could not open that chat." }, { status: 500 });
    }
  }
  const before = url.searchParams.get("before") ?? undefined;
  const limitParam = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : undefined;

  const { conversationId, messages, hasMore, nextBefore } = await loadRecentMessages(
    supabase,
    user.id,
    { before, limit }
  );
  return Response.json({ signedIn: true, userId: user.id, conversationId, messages, hasMore, nextBefore });
}

/**
 * DELETE /api/coach/history — archive the user's active conversations so
 * "New conversation" starts clean on the next turn and reloads don't replay
 * the old thread. Rows are kept (archived_at set), not deleted.
 */
export async function DELETE(request: Request) {
  const identity = await readApiIdentity();
  if (identity.status === "unavailable") return identityUnavailable();
  if (identity.status === "signed-out") return Response.json({ signedIn: false });
  const { supabase, user } = identity;
  const conflict = rejectChangedOwner(request, user.id);
  if (conflict) return conflict;

  const { error } = await supabase
    .from("coach_conversations")
    .update({ archived_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("archived_at", null);
  if (error) {
    // The database message can name tables, roles and rows; the browser prints this body in the chat.
    console.error("coach history archive failed", { errorClass: coachErrorClass(error) });
    return Response.json({ error: "Could not start a new conversation." }, { status: 500 });
  }
  return Response.json({ signedIn: true, archived: true });
}
