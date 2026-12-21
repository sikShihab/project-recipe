"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, FolderHeart, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type CollectionRow = { id: string; name: string; description: string | null; recipe_collection_items?: Array<{ count: number }> };

export function CollectionManager({ initialCollections }: { initialCollections: CollectionRow[] }) {
  const [collections, setCollections] = useState(initialCollections);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function createCollection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const result = await response.json() as { collection?: CollectionRow; error?: { message?: string } };
    if (!response.ok || !result.collection) setError(result.error?.message ?? "Could not create collection.");
    else {
      setCollections([...collections, result.collection].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
    }
    setBusy(false);
  }

  async function renameCollection(collection: CollectionRow) {
    const nextName = window.prompt("Choose a new collection name", collection.name)?.trim();
    if (!nextName || nextName === collection.name) return;
    const response = await fetch(`/api/collections/${collection.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nextName }),
    });
    const result = await response.json() as { collection?: CollectionRow; error?: { message?: string } };
    if (!response.ok || !result.collection) setError(result.error?.message ?? "Could not rename collection.");
    else setCollections(collections.map((item) => item.id === collection.id ? result.collection! : item).sort((a, b) => a.name.localeCompare(b.name)));
  }

  async function deleteCollection(collection: CollectionRow) {
    if (!window.confirm(`Delete “${collection.name}”? Recipes in your cookbook will not be deleted.`)) return;
    const response = await fetch(`/api/collections/${collection.id}`, { method: "DELETE" });
    if (!response.ok) setError("Could not delete collection.");
    else setCollections(collections.filter((item) => item.id !== collection.id));
  }

  return (
    <div>
      <form onSubmit={createCollection} className="mb-6 flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 sm:flex-row">
        <Input aria-label="Collection name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="A new collection, like Sunday suppers" />
        <Button type="submit" disabled={busy}><Plus size={16} /> Create collection</Button>
      </form>
      {error && <p role="alert" className="mb-4 text-sm text-red-800">{error}</p>}
      {collections.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {collections.map((collection) => <article key={collection.id} className="rounded-lg border border-line bg-surface p-5">
          <div className="flex items-start justify-between">
            <span className="grid size-10 place-items-center rounded-full bg-forest-soft text-forest"><FolderHeart size={18} /></span>
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => renameCollection(collection)}>Rename</Button>
              <Button variant="ghost" size="sm" aria-label={`Delete ${collection.name}`} onClick={() => deleteCollection(collection)}><Trash2 size={15} /></Button>
            </div>
          </div>
          <Link href={`/collections/${collection.id}`} className="mt-4 block">
            <h2 className="editorial-title text-2xl hover:text-forest">{collection.name}</h2>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><BookOpen size={13} />Open collection</p>
          </Link>
        </article>)}
      </div> : <div className="rounded-lg border border-dashed border-line bg-surface px-6 py-14 text-center"><h2 className="editorial-title text-2xl">Make a shelf of your own</h2><p className="mt-2 text-sm text-muted">Create a collection for dishes you want to find again.</p></div>}
    </div>
  );
}
