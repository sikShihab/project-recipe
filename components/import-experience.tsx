"use client";

import { useState } from "react";
import { BookOpenText, ClipboardPaste, Link2, Upload } from "lucide-react";
import { ImportForm } from "@/components/import-form";
import { PasteRecipeForm } from "@/components/paste-recipe-form";
import { VideoLinkImportForm } from "@/components/video-link-import-form";
import { VideoUploadForm } from "@/components/video-upload-form";
import { detectSourcePlatform } from "@/lib/importing/platforms";

const modes = [
  { id: "video-link", label: "Video link", icon: Link2 },
  { id: "upload", label: "Upload video", icon: Upload },
  { id: "text", label: "Recipe text", icon: ClipboardPaste },
  { id: "website", label: "Recipe website", icon: BookOpenText },
] as const;

type Mode = typeof modes[number]["id"];

export function ImportExperience({
  initialUrl,
  maxVideoBytes,
  aiExtractionEnabled,
}: {
  initialUrl: string;
  maxVideoBytes: number;
  aiExtractionEnabled: boolean;
}) {
  const initialPlatform = initialUrl ? detectSourcePlatform(new URL(initialUrl).hostname) : "website";
  const [mode, setMode] = useState<Mode>(initialPlatform === "website" ? "website" : "video-link");
  const [videoUrl, setVideoUrl] = useState(initialPlatform === "website" ? "" : initialUrl);
  const [websiteUrl, setWebsiteUrl] = useState(initialPlatform === "website" ? initialUrl : "");

  return <div>
    <div role="tablist" aria-label="Recipe import method" className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-[#f2f1e9] p-1 sm:grid-cols-4">
      {modes.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          aria-controls="import-mode-panel"
          onClick={() => setMode(id)}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors ${mode === id ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
        >
          <Icon size={16} />{label}
        </button>
      ))}
    </div>
    <div id="import-mode-panel" role="tabpanel" className="mt-4">
      {mode === "video-link" && <VideoLinkImportForm
        url={videoUrl}
        onUrlChange={setVideoUrl}
        onUploadFallback={() => setMode("upload")}
      />}
      {mode === "upload" && <VideoUploadForm
        maxBytes={maxVideoBytes}
        sourceUrl={videoUrl}
        onSourceUrlChange={setVideoUrl}
      />}
      {mode === "text" && <PasteRecipeForm aiExtractionEnabled={aiExtractionEnabled} />}
      {mode === "website" && <ImportForm initialUrl={websiteUrl} />}
    </div>
  </div>;
}