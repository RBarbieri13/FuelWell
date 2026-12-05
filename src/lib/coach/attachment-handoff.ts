/**
 * Files picked on the Attachments page ride to the Coach composer in memory, so photos and
 * documents never land in the URL or in browser storage. A full reload drops them.
 */
export type HandedFiles = { files: File[]; prompt?: string };

let pending: HandedFiles | null = null;

export function handOffFiles(files: File[], prompt?: string) {
  pending = files.length > 0 ? { files, prompt } : null;
}

export function takeHandedFiles(): HandedFiles | null {
  const next = pending;
  pending = null;
  return next;
}
