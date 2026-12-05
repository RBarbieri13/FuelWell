/**
 * Two letters for an avatar: first and last word of the name, else the first
 * two letters of the email's local part, else "?". Letters only, so a name
 * like "Ana-María (Coach)" reads "AC" rather than "A(".
 */
export function initialsFor(name: string | null | undefined, email?: string | null) {
  const words = (name ?? "")
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
  if (words.length >= 2) return (first(words[0]) + first(words[words.length - 1])).toUpperCase();
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join("").toUpperCase();
  const local = (email ?? "").split("@")[0].replace(/[^\p{L}\p{N}]/gu, "");
  if (local) return Array.from(local).slice(0, 2).join("").toUpperCase();
  return "?";
}

function first(word: string) {
  return Array.from(word)[0] ?? "";
}
