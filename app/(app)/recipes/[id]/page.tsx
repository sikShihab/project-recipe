import { notFound } from "next/navigation";
import { RecipeView } from "@/components/recipe-view";
import { requireUser } from "@/lib/auth";
import { getRecipe, sortRecipeChildren } from "@/lib/recipes/data";

type Props = { params: Promise<{ id: string }> };

export default async function PrivateRecipePage({ params }: Props) {
  const { id } = await params;
  const { supabase, user } = await requireUser(`/recipes/${id}`);
  const recipe = await getRecipe(supabase, id);
  if (!recipe || recipe.owner_id !== user.id) notFound();
  const [favorite, collectionResult] = await Promise.all([
    supabase.from("recipe_favorites").select("recipe_id").eq("user_id", user.id).eq("recipe_id", id).maybeSingle(),
    supabase.from("recipe_collections").select("id,name").eq("owner_id", user.id).order("name"),
  ]);
  return <RecipeView recipe={sortRecipeChildren(recipe)} owner favorite={Boolean(favorite.data)} collections={collectionResult.data ?? []} />;
}
