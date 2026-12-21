import { notFound } from "next/navigation";
import Link from "next/link";
import { RecipeCard } from "@/components/recipe-card";
import { RemoveFromCollection } from "@/components/remove-from-collection";
import { EmptyState } from "@/components/empty-state";
import { requireUser } from "@/lib/auth";
import { getRecipe, sortRecipeChildren } from "@/lib/recipes/data";

type Props = { params: Promise<{ id: string }> };

export default async function CollectionPage({ params }: Props) {
  const { id } = await params;
  const { supabase, user } = await requireUser(`/collections/${id}`);
  const { data: collection } = await supabase.from("recipe_collections").select("*")
    .eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!collection) notFound();
  const { data: items, error } = await supabase.from("recipe_collection_items").select("recipe_id")
    .eq("collection_id", id).order("added_at", { ascending: false });
  if (error) throw new Error("Could not load collection recipes.");
  const loaded = await Promise.all((items ?? []).map((item) => getRecipe(supabase, item.recipe_id)));
  const recipes = loaded.filter((recipe) => recipe && (recipe.owner_id === user.id || recipe.visibility === "published")).map((recipe) => sortRecipeChildren(recipe!));
  return <div>
    <Link href="/collections" className="text-sm text-muted underline underline-offset-4">← All collections</Link>
    <p className="mt-7 text-xs font-semibold uppercase tracking-[.15em] text-forest">Your collection</p>
    <h1 className="editorial-title mt-2 text-4xl sm:text-5xl">{collection.name}</h1>
    {collection.description && <p className="mt-2 text-sm text-muted">{collection.description}</p>}
    {recipes.length ? <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{recipes.map((recipe) => <div key={recipe.id}><RecipeCard recipe={recipe} publicRecipe={recipe.visibility === "published" && recipe.owner_id !== user.id} /><RemoveFromCollection collectionId={id} recipeId={recipe.id} /></div>)}</div> : <div className="mt-8"><EmptyState title="This shelf is waiting" description="Add recipes from their detail page using the collection control." /></div>}
  </div>;
}
