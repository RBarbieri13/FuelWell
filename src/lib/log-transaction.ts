import type { SupabaseClient } from "@supabase/supabase-js";

export type LogWrite = { expected: string | null; key: string; committed?: string };
export class LogConflict extends Error {}

export function requestLogWrite(request: Request): LogWrite {
  return { expected: request.headers.get("x-fuelwell-revision"), key: request.headers.get("idempotency-key") ?? crypto.randomUUID() };
}

export async function readLogRevision(db: SupabaseClient, owner: string): Promise<string> {
  const { data, error } = await db.from("coach_action_revisions").select("revision").eq("user_id", owner).single();
  if (error || !data?.revision) throw new Error("Unable to load the saved version.");
  return data.revision;
}

export async function commitLogChange(
  db: SupabaseClient, owner: string, date: string, zone: string, kind: string, value: unknown, write?: LogWrite,
) {
  const { data, error } = await db.rpc("apply_log_change", {
    p_owner: owner, p_day: date, p_zone: zone, p_kind: kind, p_value: value,
    p_revision: write?.expected ?? null, p_request: write?.key ?? crypto.randomUUID(),
  });
  if (error?.code === "40001") throw new LogConflict("Saved data changed. Refresh before trying again.");
  if (error) throw new Error("Your changes could not be saved. Refresh and try again.");
  if (write) write.committed = data;
}
