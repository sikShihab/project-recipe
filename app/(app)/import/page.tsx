import Link from "next/link";
import { ArrowLeft, Camera, CirclePlay } from "lucide-react";
import { ImportForm } from "@/components/import-form";
import { PasteRecipeForm } from "@/components/paste-recipe-form";
import { requireUser } from "@/lib/auth";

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
      <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Paste a public recipe link. We’ll look for recipe details, keep the source attached, and save a private draft for you to review.</p>
      {aiExtractionEnabled && <p className="mt-2 max-w-2xl text-xs leading-5 text-muted">AI extraction is enabled. Accessible text from imported pages is sent to the configured AI provider to identify recipe details.</p>}
      <div className="mt-8"><ImportForm initialUrl={url} /></div>
      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-line bg-surface p-4"><p className="text-sm font-semibold">Recipe websites</p><p className="mt-1 text-xs leading-5 text-muted">Structured data and accessible page content are checked first.</p></div>
        <div className="rounded-lg border border-line bg-surface p-4"><p className="flex items-center gap-2 text-sm font-semibold"><Camera size={15} /> Instagram & social</p><p className="mt-1 text-xs leading-5 text-muted">Only public, accessible content can be imported. Private posts stay private.</p></div>
        <div className="rounded-lg border border-line bg-surface p-4"><p className="flex items-center gap-2 text-sm font-semibold"><CirclePlay size={15} /> YouTube & video</p><p className="mt-1 text-xs leading-5 text-muted">Captions and descriptions are used only when permitted and accessible.</p></div>
      </div>
      <p className="mt-6 text-center text-xs text-muted">Can’t import a link? <Link href="/recipes/new" className="font-medium text-forest underline underline-offset-4">Add the recipe by hand</Link></p>
      <div className="mt-10 border-t border-line pt-8"><PasteRecipeForm aiExtractionEnabled={aiExtractionEnabled} /></div>
    </div>
  );
}
