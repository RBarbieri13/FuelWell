import type { UserMenuSession } from "@/components/layout/user-menu";

// Only the signed-out sample session gets a label. A signed-in account must
// never see it, and an anonymous visitor is redirected before the shell renders.
export function sessionModeLabel(session: UserMenuSession) {
  if (session !== "preview") return null;
  return { text: "Sample mode", detail: "Sample data. Changes stay on this device." };
}
