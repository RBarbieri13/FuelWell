import type { Viewport } from "next";
import { readAppIdentity } from "@/lib/app-identity";
import { PreviewIdentityProvider } from "@/components/auth/preview-identity";

export const viewport: Viewport = { themeColor: "#f1f6f3" };

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const identity = await readAppIdentity();
  const scope = identity.mode === "authenticated" ? identity.user.id : identity.mode === "preview" ? "preview" : null;
  return (
    <PreviewIdentityProvider scope={scope}>
      {children}
    </PreviewIdentityProvider>
  );
}
