import type { SupabaseClient } from "@supabase/supabase-js";

const bucket = "coach-artifacts";

async function objectPage(client: SupabaseClient, owner: string, after: string) {
  const { data, error } = await client.rpc("own_coach_object_paths", { after_path: after });
  if (error || !Array.isArray(data)) throw new Error("Attachment listing unavailable.");
  return data.map((row: { path?: unknown }) => {
    const path = row?.path;
    if (typeof path !== "string" || !path.startsWith(owner + "/") ||
      path === after || path.split("/").some(part => !part || part === "." || part === "..")) {
      throw new Error("Invalid attachment path.");
    }
    return path;
  });
}

export async function exportCoachObjects(client: SupabaseClient, owner: string) {
  const attachments: { path: string; downloadUrl: string }[] = [];
  let after = "";
  for (;;) {
    const paths = await objectPage(client, owner, after);
    if (!paths.length) return attachments;
    const { data, error } = await client.storage.from(bucket).createSignedUrls(paths, 3600, { download: true });
    if (error || !data || data.length !== paths.length) throw new Error("Attachment links unavailable.");
    for (const file of data) {
      if (file.error || !file.signedUrl || !file.path || !paths.includes(file.path)) {
        throw new Error("Attachment links incomplete.");
      }
      attachments.push({ path: file.path, downloadUrl: file.signedUrl });
    }
    after = paths[paths.length - 1];
  }
}

export async function removeCoachObjects(client: SupabaseClient, owner: string) {
  let previous = "";
  for (;;) {
    const paths = await objectPage(client, owner, "");
    if (!paths.length) return;
    if (previous === paths[0]) throw new Error("Storage cleanup incomplete.");
    const { error } = await client.storage.from(bucket).remove(paths);
    if (error) throw new Error("Attachment removal failed.");
    previous = paths[0];
  }
}
