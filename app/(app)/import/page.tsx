import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ImportExperience } from "@/components/import-experience";
import { requireUser } from "@/lib/auth";
import { getVideoMaxBytes } from "@/lib/importing/media/config";

type Props = { searchParams: Promise<{ url?: string }> };

export default async function ImportPage({ searchParams }: Props) {
  await requireUser("/import");
  const { url = "" } = await searchParams;
  const aiExtractionEnabled = Boolean(process.env.AI_API_KEY && process.env.AI_MODEL);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/dashboard" className="mb-7 inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Your cookbook</Link>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">Save something good</p>
      <h1 className="editorial-title mt-3 text-4xl sm:text-5xl">Bring a recipe home.</h1>
      <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Import a video, recipe page, or pasted text. Every result stays private until you choose to publish it.</p>
      {aiExtractionEnabled && <p className="mt-2 max-w-2xl text-xs leading-5 text-muted">Video and text analysis uses the configured Gemini model; extracted details are saved as a private draft for review.</p>}
      <div className="mt-8"><ImportExperience initialUrl={url} maxVideoBytes={getVideoMaxBytes()} aiExtractionEnabled={aiExtractionEnabled} /></div>
      <p className="mt-6 text-center text-xs text-muted">Prefer to enter it yourself? <Link href="/recipes/new" className="font-medium text-forest underline underline-offset-4">Create a recipe</Link></p>
    </div>
  );
}
