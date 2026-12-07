import type { UserMenuSession } from "@/components/layout/user-menu";

// Only the signed-out sample session gets a label. A signed-in account must
// never see it, and an anonymous visitor is redirected before the shell renders.
// Someone who started from nothing in preview has no sample data, so the label
// must not say there is any (cohesion audit #35).
export function sessionModeLabel(session: UserMenuSession, newPreviewUser = false) {
  if (session !== "preview") return null;
  if (newPreviewUser) return { text: "Preview account", detail: "Changes stay on this device." };
  return { text: "Sample mode", detail: "Sample data. Changes stay on this device." };
}
