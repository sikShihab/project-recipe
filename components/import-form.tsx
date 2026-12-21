"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Link2, LoaderCircle, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function ImportForm({ initialUrl = "" }: { initialUrl?: string }) {
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setStatus("Checking the source and looking for recipe details…");
    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const result = await response.json() as { recipeId?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message ?? "We couldn't import that link.");
      if (!result.recipeId) throw new Error("The import finished without a recipe draft.");
      router.push(`/recipes/${result.recipeId}/edit`);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We couldn't import that link.");
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-8">
      <div className="mb-5 flex size-11 items-center justify-center rounded-full bg-forest-soft text-forest"><Link2 size={20} /></div>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="recipe-url" className="text-sm font-semibold">Paste a recipe link</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input id="recipe-url" type="url" required value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" />
          <Button type="submit" size="lg" disabled={busy} className="shrink-0">
            {busy ? <LoaderCircle className="animate-spin" size={17} /> : <Sparkles size={17} />}
            {busy ? "Looking…" : "Find recipe"} <ArrowRight size={16} />
          </Button>
        </div>
      </form>
      {status && <p role="status" className="mt-4 text-sm text-muted">{status}</p>}
      {error && <div role="alert" className="mt-4 rounded-md bg-[#f9ece6] p-3 text-sm text-[#813a2c]">{error} <Link className="ml-1 font-semibold underline" href="/recipes/new">Add it manually</Link></div>}
      <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-muted"><Sparkles size={14} className="mt-0.5 shrink-0" />Imports work with accessible public pages. Some social links limit access; your draft always stays private and you can finish it by hand.</p>
    </div>
  );
}
