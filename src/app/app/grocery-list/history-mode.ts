import type { StoredDocumentMode } from "@/lib/use-preferences";

// Never "server" after a read that failed: history is then empty on screen,
// and the next archive would replace the saved lists the read did not fetch.
export function historyModeAfterLoad(loaded: boolean): StoredDocumentMode {
  return loaded ? "server" : "failed";
}
