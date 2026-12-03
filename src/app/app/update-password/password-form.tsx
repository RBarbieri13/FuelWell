"use client";

import { useState, type FormEvent } from "react";
import { savePassword } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PasswordForm({ owner }: { owner: string }) {
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const message = await savePassword(owner, password);
      if (message) throw new Error(message);
      window.location.replace("/app/dashboard");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your password could not be updated. Try again.");
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6 px-4 py-12">
      <h1 className="text-2xl font-black">Set a new password</h1>
      <form className="space-y-4" onSubmit={submit}>
        <Input label="New password" type="password" autoComplete="new-password" required minLength={8}
          value={password} onChange={event => setPassword(event.target.value)} />
        {error && <p role="alert">{error}</p>}
        <Button type="submit" loading={saving}>Save password</Button>
      </form>
    </section>
  );
}
