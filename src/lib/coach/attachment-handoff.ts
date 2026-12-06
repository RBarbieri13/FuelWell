import "client-only";

/**
 * Files picked on the Attachments page ride to the Coach composer in memory, so photos and
 * documents never land in the URL or in browser storage. A full reload drops them.
 */
export type HandedFiles = { files: File[]; prompt?: string; send?: boolean };

let pending: HandedFiles | null = null;

/** `send` asks Coach to send the prompt with the files at once, for a flow the member already started. */
export function handOffFiles(files: File[], prompt?: string, options?: { send?: boolean }) {
  pending = files.length > 0 ? { files, prompt, ...(options?.send ? { send: true } : {}) } : null;
}

export function takeHandedFiles(): HandedFiles | null {
  const next = pending;
  pending = null;
  return next;
}
