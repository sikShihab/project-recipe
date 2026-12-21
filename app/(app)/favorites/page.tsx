import { EmptyState } from "@/components/empty-state";
import { RecipeCard } from "@/components/recipe-card";
import { requireUser } from "@/lib/auth";
import { getRecipe, sortRecipeChildren } from "@/lib/recipes/data";

export default async function FavoritesPage() {
  const { supabase, user } = await requireUser("/favorites");
  const { data: favorites, error } = await supabase.from("recipe_favorites")
    .select("recipe_id").eq("user_id", user.id).order("created_at", { ascending: false });
  if (error) throw new Error("Could not load favorites.");
  const recipes = await Promise.all((favorites ?? []).map((item) => getRecipe(supabase, item.recipe_id)));
  const visible = recipes.filter((recipe) => recipe && (recipe.owner_id === user.id || recipe.visibility === "published")).map((recipe) => sortRecipeChildren(recipe!));
  return <div>
    <p className="text-xs font-semibold uppercase tracking-[.15em] text-forest">The ones to remember</p>
    <h1 className="editorial-title mt-2 text-4xl sm:text-5xl">Favorites</h1>
    <p className="mt-2 text-sm text-muted">A short list for the next time you need a good idea.</p>
    {visible.length ? <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visible.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} favorite publicRecipe={recipe.visibility === "published" && recipe.owner_id !== user.id} />)}</div> : <div className="mt-8"><EmptyState title="Keep your favorites close" description="Tap the heart on a recipe to find it here next time." action={false} /></div>}
  </div>;
}
