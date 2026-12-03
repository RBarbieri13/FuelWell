import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { exportCoachObjects } from "@/app/api/account/objects";

describe("private attachment export", () => {
  it("returns expiring links for every owned page", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: [{ path: "first/chat/a.txt" }] })
      .mockResolvedValueOnce({ data: [{ path: "first/chat/b.txt" }] }).mockResolvedValueOnce({ data: [] });
    const createSignedUrls = vi.fn(async (paths: string[]) => ({
      data: paths.map(path => ({ path, signedUrl: "https://example.invalid/" + path, error: null })),
    }));
    const client = { rpc, storage: { from: () => ({ createSignedUrls }) } } as unknown as SupabaseClient;
    const files = await exportCoachObjects(client, "first");
    expect(files.map(file => file.path)).toEqual(["first/chat/a.txt", "first/chat/b.txt"]);
    expect(createSignedUrls).toHaveBeenCalledWith(["first/chat/a.txt"], 3600, { download: true });
    expect(rpc.mock.calls[1][1]).toEqual({ after_path: "first/chat/a.txt" });
  });

  it("rejects unrelated rows before requesting links", async () => {
    const from = vi.fn();
    const client = { rpc: async () => ({ data: [{ path: "other/chat/file" }] }), storage: { from } } as unknown as SupabaseClient;
    await expect(exportCoachObjects(client, "first")).rejects.toThrow();
    expect(from).not.toHaveBeenCalled();
  });
});
