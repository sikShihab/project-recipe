"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Clock3, CookingPot, Copy, ExternalLink, Heart, Pencil, Share2, Trash2 } from "lucide-react";
import type { RecipeRow } from "@/lib/recipes/data";
import { scaleIngredientQuantity } from "@/lib/recipes/quantity";
import { formatMinutes } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Collection = { id: string; name: string };

export function RecipeView({
  recipe,
  owner,
  favorite = false,
  collections = [],
}: {
  recipe: RecipeRow;
  owner: boolean;
  favorite?: boolean;
  collections?: Collection[];
}) {
  const router = useRouter();
  const [isFavorite, setIsFavorite] = useState(favorite);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [targetServings, setTargetServings] = useState(recipe.servings ?? 1);
  const [uploadMessage, setUploadMessage] = useState("");
  const sources = recipe.recipe_source_metadata ?? [];
  const source = sources[0];
  const ingredients = recipe.recipe_ingredients ?? [];
  const instructions = recipe.recipe_instructions ?? [];

  async function toggleFavorite() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/recipes/${recipe.id}/favorite`, { method: isFavorite ? "DELETE" : "POST" });
      if (!response.ok) throw new Error("Sign in to save this recipe to your favorites.");
      setIsFavorite(!isFavorite);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update favorite.");
    } finally {
      setBusy(false);
    }
  }

  async function changeVisibility() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/recipes/${recipe.id}/publish`, { method: recipe.visibility === "published" ? "DELETE" : "POST" });
      const result = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message ?? "Could not update publishing.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update publishing.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteRecipe() {
    if (!window.confirm("Delete this recipe and its details? This cannot be undone.")) return;
    setBusy(true);
    const response = await fetch(`/api/recipes/${recipe.id}`, { method: "DELETE" });
    if (!response.ok) {
      setMessage("We couldn't delete this recipe.");
      setBusy(false);
      return;
    }
    router.push("/cookbook");
    router.refresh();
  }

  async function addToCollection(collectionId: string) {
    if (!collectionId) return;
    const response = await fetch(`/api/collections/${collectionId}/recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipeId: recipe.id }),
    });
    setMessage(response.ok ? "Added to your collection." : "We couldn't add that recipe to the collection.");
  }

  async function copyIngredients() {
    const text = ingredients.map((item) => `${item.quantity != null ? `${item.quantity} ${item.unit ?? ""} ` : ""}${item.name}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Ingredients copied.");
    } catch {
      setMessage("Clipboard access isn't available in this browser.");
    }
  }

  async function shareRecipe() {
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: recipe.title ?? "A recipe", url: window.location.href }); } catch { /* User closed the share sheet. */ }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setMessage("Recipe link copied.");
      } catch {
        setMessage("Sharing isn't available in this browser.");
      }
    }
  }

  async function uploadImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadMessage("");
    const formData = new FormData();
    formData.set("file", file);
    const response = await fetch(`/api/recipes/${recipe.id}/image`, { method: "POST", body: formData });
    const result = await response.json() as { error?: { message?: string } };
    if (!response.ok) setUploadMessage(result.error?.message ?? "We couldn't upload that image.");
    else router.refresh();
  }

  return (
    <article className="mx-auto max-w-5xl">
      <Link href={owner ? "/cookbook" : "/discover"} className="mb-7 inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> {owner ? "Your cookbook" : "Discover recipes"}</Link>
      <header className="grid gap-8 md:grid-cols-[1fr_.8fr] md:items-center">
        <div>
          <div className="flex flex-wrap gap-2">
            {recipe.category && <Badge>{recipe.category}</Badge>}
            {recipe.cuisine && <Badge className="bg-white text-ink">{recipe.cuisine}</Badge>}
            {owner && <Badge className={recipe.visibility === "published" ? "bg-[#f3e7d8] text-[#815333]" : ""}>{recipe.visibility === "published" ? "Public" : "Private draft"}</Badge>}
          </div>
          <h1 className="editorial-title mt-4 text-4xl leading-tight sm:text-6xl">{recipe.title || "Untitled recipe"}</h1>
          {recipe.description && <p className="mt-4 max-w-xl text-base leading-7 text-muted">{recipe.description}</p>}
          <div className="mt-5 flex flex-wrap gap-4 text-sm text-muted">
            {recipe.prep_time_minutes != null && <Time label="Prep" value={recipe.prep_time_minutes} />}
            {recipe.cook_time_minutes != null && <Time label="Cook" value={recipe.cook_time_minutes} />}
            {recipe.total_time_minutes != null && <Time label="Total" value={recipe.total_time_minutes} />}
            {recipe.servings != null && <span>{recipe.servings} servings</span>}
          </div>
          {source && <p className="mt-5 text-sm text-muted">
            {source.attribution || (source.creator_name ? `Originally shared by ${source.creator_name}` : "Recipe source")}
            {source.source_url && <>{" · "}<a href={source.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-forest underline underline-offset-4">Original source <ExternalLink size={13} /></a></>}
          </p>}
          <div className="mt-6 flex flex-wrap gap-2">
            {owner && <Link href={`/recipes/${recipe.id}/edit`}><Button variant="secondary"><Pencil size={15} /> Edit</Button></Link>}
            {owner && <Button variant={recipe.visibility === "published" ? "secondary" : "primary"} onClick={changeVisibility} disabled={busy}>{recipe.visibility === "published" ? "Make private" : "Publish recipe"}</Button>}
            {!owner && <Button variant={isFavorite ? "secondary" : "primary"} onClick={toggleFavorite} disabled={busy}><Heart size={15} fill={isFavorite ? "currentColor" : "none"} />{isFavorite ? "Favorited" : "Add to favorites"}</Button>}
            {owner && <Button variant="secondary" onClick={toggleFavorite} disabled={busy}><Heart size={15} fill={isFavorite ? "currentColor" : "none"} />Favorite</Button>}
            <Button variant="secondary" onClick={shareRecipe}><Share2 size={15} /> Share</Button>
            {collections.length > 0 && (
              <select aria-label="Add to collection" defaultValue="" onChange={(event) => addToCollection(event.target.value)} className="focus-ring min-h-11 rounded-md border border-line bg-surface px-3 text-sm">
                <option value="" disabled>Add to collection</option>
                {collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
              </select>
            )}
            {owner && <Button variant="ghost" aria-label="Delete recipe" onClick={deleteRecipe} disabled={busy}><Trash2 size={16} /></Button>}
          </div>
          {message && <p role="status" className="mt-3 text-sm text-muted">{message}</p>}
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-[#e7e8d8]">
          {recipe.image_path ? (
            <Image src={`/api/recipes/${recipe.id}/image`} alt="" fill unoptimized sizes="(max-width: 768px) 100vw, 45vw" className="object-cover" />
          ) : (
            <div className="grid h-full place-items-center bg-gradient-to-br from-[#dce4d6] via-[#f2eadc] to-[#e9d8c8]">
              <span className="editorial-title text-8xl text-forest/45">{recipe.title?.charAt(0) ?? "R"}</span>
            </div>
          )}
        </div>
      </header>
      {owner && <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
        <label className="cursor-pointer rounded border border-line bg-surface px-3 py-2 font-medium hover:bg-[#f1f0e9]">
          {recipe.image_path ? "Change recipe photo" : "Add a recipe photo"}
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} />
        </label>
        <span>JPEG, PNG or WebP · up to 5 MB</span>
        {uploadMessage && <span role="alert" className="text-red-800">{uploadMessage}</span>}
      </div>}

      {recipe.dietary_labels.length > 0 && <div className="mt-7 flex flex-wrap gap-2">{recipe.dietary_labels.map((label) => <Badge key={label}>{label}</Badge>)}</div>}
      <div className="mt-10 grid gap-10 border-t border-line pt-8 md:grid-cols-[.72fr_1.28fr]">
        <section>
          <div className="flex items-end justify-between gap-3">
            <div><p className="text-xs font-semibold uppercase tracking-[.15em] text-forest">Get ready</p><h2 className="editorial-title mt-1 text-3xl">Ingredients</h2></div>
            {recipe.servings && <label className="text-xs text-muted">Servings <input className="focus-ring ml-2 w-16 rounded border border-line bg-surface px-2 py-1 text-sm text-ink" type="number" min="0.1" step="any" value={targetServings} onChange={(event) => setTargetServings(Number(event.target.value))} /></label>}
          </div>
          <div className="mt-4 flex gap-2"><Button variant="secondary" size="sm" onClick={copyIngredients}><Copy size={14} /> Copy list</Button><Link href={`/recipes/${recipe.id}/cook`}><Button size="sm"><CookingPot size={14} /> Cook mode</Button></Link></div>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {ingredients.map((item) => {
              const scaled = scaleIngredientQuantity(item.quantity, recipe.servings, targetServings, item.is_ambiguous);
              const quantity = scaled ?? item.quantity;
              return <li key={item.id} className="flex items-start gap-3 py-3.5 text-sm leading-6">
                <Check size={16} className="mt-1 shrink-0 text-forest/50" />
                <span>{quantity != null ? <span className="font-semibold">{quantity}{item.unit ? ` ${item.unit}` : ""} </span> : null}{item.name}{item.preparation ? `, ${item.preparation}` : null}{item.is_ambiguous && <span className="ml-1 text-xs text-muted">(quantity not confirmed)</span>}</span>
              </li>;
            })}
            {!ingredients.length && <li className="py-4 text-sm text-muted">No ingredients have been added yet.</li>}
          </ul>
        </section>
        <section>
          <p className="text-xs font-semibold uppercase tracking-[.15em] text-forest">Let’s make it</p><h2 className="editorial-title mt-1 text-3xl">Method</h2>
          <ol className="mt-5 space-y-5">
            {instructions.map((item, index) => <li key={item.id} className="flex gap-4">
              <span className="editorial-title grid size-9 shrink-0 place-items-center rounded-full bg-forest-soft text-sm text-forest">{index + 1}</span>
              <p className="pt-1 text-sm leading-7">{item.instruction}</p>
            </li>)}
            {!instructions.length && <li className="text-sm text-muted">No instructions have been added yet.</li>}
          </ol>
        </section>
      </div>
      {owner && recipe.recipe_private_notes?.[0]?.notes && <section className="mt-9 rounded-lg border border-line bg-[#f0eee6] p-5"><h2 className="editorial-title text-xl">Your notes</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">{recipe.recipe_private_notes[0].notes}</p></section>}
    </article>
  );
}

function Time({ label, value }: { label: string; value: number }) {
  return <span className="flex items-center gap-1.5"><Clock3 size={15} />{label}: {formatMinutes(value)}</span>;
}
