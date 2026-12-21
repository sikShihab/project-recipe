"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ProfileForm({ initialName, email }: { initialName: string; email: string }) {
  const [name, setName] = useState(initialName);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: name }),
    });
    const result = await response.json() as { error?: { message?: string } };
    if (!response.ok) setError(result.error?.message ?? "We couldn't save your settings.");
    else setMessage("Your settings have been saved.");
    setBusy(false);
  }

  return <form onSubmit={submit} className="max-w-xl space-y-5 rounded-lg border border-line bg-surface p-6">
    <label className="block space-y-2 text-sm font-medium">Display name<Input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} /></label>
    <label className="block space-y-2 text-sm font-medium">Email address<Input value={email} readOnly disabled /></label>
    <p className="text-xs leading-5 text-muted">Email and password security are managed by Supabase Auth.</p>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="text-sm text-forest">{message}</p>}
    <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button>
  </form>;
}
