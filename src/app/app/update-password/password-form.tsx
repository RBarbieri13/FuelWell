"use client";

import { useState, type FormEvent } from "react";
import { savePassword } from "./actions";
import { Button } from "@/components/ui/button";
import { PasswordChecklist, PasswordField } from "@/components/auth/auth-shell";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AUTH_FAILURE } from "@/components/auth/auth-request";

export function PasswordForm({ owner }: { owner: string }) {
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    let message: string | null;
    try {
      message = await savePassword(owner, password);
    } catch {
      message = AUTH_FAILURE.password;
    }
    if (message) {
      setError(message);
      setSaving(false);
      return;
    }
    window.location.replace("/app/dashboard");
  }

  return (
    <section className="mx-auto w-full max-w-md space-y-5 px-4 pt-2 md:px-0 md:py-8">
      <PageHeader title="Set a new password" />
      <Card padding="md">
        <form className="space-y-4" onSubmit={submit}>
          <div>
            <PasswordField id="new-password" label="New password" autoComplete="new-password" required minLength={8}
              aria-describedby="new-password-rules" value={password} onChange={event => setPassword(event.target.value)} />
            <PasswordChecklist id="new-password-rules" password={password} />
          </div>
          {error && (
            <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm leading-5 text-rose-700">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" loading={saving}>Save password</Button>
        </form>
      </Card>
    </section>
  );
}
