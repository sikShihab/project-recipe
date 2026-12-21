import { notFound } from "next/navigation";
import { CookingMode } from "@/components/cooking-mode";
import { requireUser } from "@/lib/auth";
import { getRecipe, sortRecipeChildren } from "@/lib/recipes/data";

type Props = { params: Promise<{ id: string }> };

export default async function CookPage({ params }: Props) {
  const { id } = await params;
  const { supabase, user } = await requireUser(`/recipes/${id}/cook`);
  const recipe = await getRecipe(supabase, id);
  if (!recipe || recipe.owner_id !== user.id) notFound();
  return <CookingMode recipe={sortRecipeChildren(recipe)} />;
}
