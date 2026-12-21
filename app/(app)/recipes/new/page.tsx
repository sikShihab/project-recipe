import { RecipeEditor } from "@/components/recipe-editor";
import { requireUser } from "@/lib/auth";

export default async function NewRecipePage() {
  await requireUser("/recipes/new");
  return <RecipeEditor />;
}
