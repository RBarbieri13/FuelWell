import { headers } from "next/headers";
import { PreviewIdentityProvider } from "@/components/auth/preview-identity";
import { isPreviewHost } from "@/lib/preview-session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <PreviewIdentityProvider scope={isPreviewHost((await headers()).get("host")) ? "preview" : null}>
      {children}
    </PreviewIdentityProvider>
  );
}
