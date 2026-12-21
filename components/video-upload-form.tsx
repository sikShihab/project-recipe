"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const videoExtensions = new Map([
  ["video/mp4", "mp4"],
  ["video/quicktime", "mov"],
  ["video/webm", "webm"],
  ["video/x-msvideo", "avi"],
  ["video/avi", "avi"],
  ["video/x-flv", "flv"],
]);

type Props = {
  maxBytes: number;
  sourceUrl: string;
  onSourceUrlChange: (value: string) => void;
};

export function VideoUploadForm({ maxBytes, sourceUrl, onSourceUrlChange }: Props) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    let storagePath: string | null = null;
    const supabase = createSupabaseBrowserClient();
    try {
      if (!supabase) throw new Error("Video uploads are not configured.");
      if (file.size > maxBytes) throw new Error(`Choose a video under ${Math.ceil(maxBytes / 1024 / 1024)} MB.`);
      const extension = videoExtensions.get(file.type);
      if (!extension) throw new Error("Use an MP4, MOV, WebM, AVI, or FLV video.");
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Sign in again before uploading a video.");

      storagePath = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("recipe-video-imports").upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });
      if (uploadError) throw new Error("We couldn't upload that video. Try a smaller supported file.");

      const response = await fetch("/api/import/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storagePath, sourceUrl: sourceUrl.trim() || null }),
      });
      const result = await response.json() as { recipeId?: string; error?: { message?: string } };
      if (!response.ok || !result.recipeId) throw new Error(result.error?.message ?? "We couldn't analyze that video.");
      router.push(`/recipes/${result.recipeId}/edit`);
      router.refresh();
    } catch (reason) {
      if (storagePath && supabase) {
        await supabase.storage.from("recipe-video-imports").remove([storagePath]);
      }
      setError(reason instanceof Error ? reason.message : "We couldn't analyze that video.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-5 sm:p-7">
      <form onSubmit={submit} className="space-y-4">
        <label htmlFor="video-file" className="block space-y-2 text-sm font-medium">
          Video file
          <Input
            id="video-file"
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-msvideo,video/avi,video/x-flv"
            required
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setError("");
            }}
          />
        </label>
        <label htmlFor="video-source-url" className="block space-y-2 text-sm font-medium">
          Original video link (optional)
          <Input id="video-source-url" type="url" value={sourceUrl} onChange={(event) => onSourceUrlChange(event.target.value)} placeholder="https://" />
        </label>
        {file && <p className="text-xs text-muted">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</p>}
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        <Button type="submit" disabled={busy || !file}>
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
          {busy ? "Analyzing video…" : "Extract recipe"}
        </Button>
      </form>
    </div>
  );
}