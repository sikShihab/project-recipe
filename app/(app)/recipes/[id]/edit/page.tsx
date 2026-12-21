import { notFound } from "next/navigation";
import { RecipeEditor } from "@/components/recipe-editor";
import { requireUser } from "@/lib/auth";
import { getRecipe, sortRecipeChildren } from "@/lib/recipes/data";

type Props = { params: Promise<{ id: string }> };

export default async function EditRecipePage({ params }: Props) {
  const { id } = await params;
  const { supabase, user } = await requireUser(`/recipes/${id}/edit`);
  const recipe = await getRecipe(supabase, id);
  if (!recipe || recipe.owner_id !== user.id) notFound();
  return <RecipeEditor recipe={sortRecipeChildren(recipe)} />;
}
