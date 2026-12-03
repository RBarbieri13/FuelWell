import { readAppIdentity } from "@/lib/app-identity";
import { SAMPLE_USER } from "@/lib/preview-session";
import { getRecentAudit } from "@/lib/coach/audit";

/** E6: the user's own Coach tool-call activity, shown under Settings. */
export async function GET() {
  const identity = await readAppIdentity().catch(() => null);
  if (!identity) return Response.json({ error: "Account verification is unavailable." }, { status: 503 });
  if (identity.mode === "anonymous") {
    return Response.json({ error: "Sign in required." }, { status: 401 });
  }

  if (identity.mode === "authenticated") {
    const { user, supabase } = identity;
    const { data, error } = await supabase
      .from("coach_audit")
      .select("id, correlation_id, tool, result_summary, ts")
      .eq("user_id", user.id)
      .order("ts", { ascending: false })
      .limit(50);
    if (error) return Response.json({ error: "Coach activity is temporarily unavailable." }, { status: 503 });
    return Response.json({
      rows: (data ?? []).map((r) => ({ tool: r.tool, summary: r.result_summary, ts: r.ts, correlationId: r.correlation_id ?? r.id })),
    });
  }

  return Response.json({
    rows: getRecentAudit(SAMPLE_USER.id)
      .slice()
      .reverse()
      .map((r) => ({ tool: r.tool, summary: r.resultSummary, ts: r.ts })),
  });
}
