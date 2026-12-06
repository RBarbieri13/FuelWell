import { cookies } from "next/headers";
import { PREVIEW_KIND_COOKIE, previewKindFor, type PreviewKind } from "@/lib/preview-kind-cookie";

export async function serverPreviewKind(mode: string): Promise<PreviewKind | null> {
  if (mode !== "preview") return null;
  return previewKindFor(mode, (await cookies()).get(PREVIEW_KIND_COOKIE)?.value);
}
