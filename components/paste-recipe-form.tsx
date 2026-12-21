"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function PasteRecipeForm({ aiExtractionEnabled = false }: { aiExtractionEnabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/import/text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: String(formData.get("title") ?? "").trim() || null,
          text: String(formData.get("text") ?? ""),
          sourceUrl: String(formData.get("sourceUrl") ?? "").trim() || null,
        }),
      });
      const result = await response.json() as { recipeId?: string; error?: { message?: string } };
      if (!response.ok || !result.recipeId) throw new Error(result.error?.message ?? "We couldn't create that draft.");
      router.push(`/recipes/${result.recipeId}/edit`);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We couldn't create that draft.");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="space-y-4 rounded-lg border border-line bg-surface p-5 sm:p-7">
    <div><h2 className="editorial-title text-2xl">Paste the recipe instead</h2><p className="mt-1 text-sm leading-6 text-muted">If the link is closed or unavailable, paste text you’re allowed to use. It stays in private notes for you to review.</p>{aiExtractionEnabled && <p className="mt-2 text-xs leading-5 text-muted">AI extraction is enabled. Submitting pasted text also sends it to the configured AI provider to identify recipe details.</p>}</div>
    <label className="block space-y-2 text-sm font-medium">Title, if known<Input name="title" maxLength={200} placeholder="Optional" /></label>
    <label className="block space-y-2 text-sm font-medium">Recipe text<Textarea name="text" required minLength={1} maxLength={20_000} placeholder={"Paste the ingredients or method here…"} /></label>
    <label className="block space-y-2 text-sm font-medium">Original link, if you have it<Input name="sourceUrl" type="url" placeholder="https://" /></label>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    <Button type="submit" disabled={busy}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ClipboardPaste size={16} />}{busy ? "Creating draft…" : "Save pasted text privately"}</Button>
  </form>;
}
