"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, LoaderCircle, Link2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = {
  url: string;
  onUrlChange: (value: string) => void;
  onUploadFallback: () => void;
};

export function VideoLinkImportForm({ url, onUrlChange, onUploadFallback }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const result = await response.json() as {
        recipeId?: string;
        error?: { message?: string; code?: string };
      };
      if (!response.ok || !result.recipeId) {
        throw Object.assign(new Error(result.error?.message ?? "We couldn't analyze that video."), {
          code: result.error?.code,
        });
      }
      router.push(`/recipes/${result.recipeId}/edit`);
      router.refresh();
    } catch (reason) {
      setError({
        message: reason instanceof Error ? reason.message : "We couldn't analyze that video.",
        code: reason && typeof reason === "object" && "code" in reason && typeof reason.code === "string"
          ? reason.code
          : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-5 sm:p-7">
      <form onSubmit={submit} className="space-y-4">
        <label htmlFor="video-url" className="block space-y-2 text-sm font-medium">
          Social video link
          <Input id="video-url" type="url" required value={url} onChange={(event) => onUrlChange(event.target.value)} placeholder="Instagram, Facebook, TikTok, or YouTube URL" />
        </label>
        <Button type="submit" disabled={busy || !url.trim()}>
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Link2 size={16} />}
          {busy ? "Checking video…" : "Analyze video"} <ArrowRight size={15} />
        </Button>
      </form>
      {error && <div role="alert" className="mt-4 rounded-md bg-[#f9ece6] p-3 text-sm text-[#813a2c]">
        <p>{error.message}</p>
        {error.code === "video_upload_required" ? (
          <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={onUploadFallback}>
            <Upload size={15} /> Upload this video
          </Button>
        ) : (
          <Link className="mt-2 inline-block font-semibold underline" href="/recipes/new">Add it manually</Link>
        )}
      </div>}
    </div>
  );
}