import { redirect } from "next/navigation";
import { resolveAppIdentity } from "@/lib/app-identity";
import { PasswordForm } from "./password-form";

export default async function UpdatePasswordPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode !== "authenticated") redirect("/forgot-password");
  return <PasswordForm owner={identity.user.id} />;
}
