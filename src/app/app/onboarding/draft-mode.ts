import type { StoredDocumentMode } from "@/lib/use-preferences";

// Never "server" after a read that failed: the form then holds blank defaults,
// and autosave would put them over the progress the read did not fetch.
export function draftModeAfterLoad(loaded: boolean): StoredDocumentMode {
  return loaded ? "server" : "failed";
}
