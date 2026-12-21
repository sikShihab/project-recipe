import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RecipeView } from "@/components/recipe-view";
import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPublicRecipe, sortRecipeChildren } from "@/lib/recipes/data";

type Props = { params: Promise<{ id: string }> };

async function loadRecipe(id: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  return getPublicRecipe(supabase, id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const recipe = await loadRecipe(id);
  if (!recipe) return { title: "Recipe not found", robots: { index: false, follow: false } };
  const title = recipe.title ?? "Recipe";
  return {
    title,
    description: recipe.description ?? `A recipe shared on Project Recipe.`,
    alternates: { canonical: `/r/${recipe.id}` },
    openGraph: {
      type: "article",
      title,
      description: recipe.description ?? undefined,
      url: `/r/${recipe.id}`,
      images: recipe.image_path ? [`/api/recipes/${id}/image`] : undefined,
    },
  };
}

function toIsoDuration(minutes: number | null) {
  return minutes == null ? undefined : `PT${minutes}M`;
}

export default async function PublicRecipePage({ params }: Props) {
  const { id } = await params;
  const [recipe, user] = await Promise.all([loadRecipe(id), getCurrentUser()]);
  if (!recipe) notFound();
  const supabase = await createSupabaseServerClient();
  const owner = Boolean(user && recipe.owner_id === user.id);
  const [favorite, collections] = user && supabase
    ? await Promise.all([
      supabase.from("recipe_favorites").select("recipe_id").eq("user_id", user.id).eq("recipe_id", id).maybeSingle(),
      supabase.from("recipe_collections").select("id,name").eq("owner_id", user.id).order("name"),
    ])
    : [null, null];

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: recipe.title ?? undefined,
    description: recipe.description ?? undefined,
    recipeCuisine: recipe.cuisine ?? undefined,
    recipeCategory: recipe.category ?? undefined,
    recipeYield: recipe.servings ? `${recipe.servings} servings` : undefined,
    prepTime: toIsoDuration(recipe.prep_time_minutes),
    cookTime: toIsoDuration(recipe.cook_time_minutes),
    totalTime: toIsoDuration(recipe.total_time_minutes),
    recipeIngredient: (recipe.recipe_ingredients ?? []).map((item) =>
      `${item.quantity != null ? `${item.quantity} ${item.unit ?? ""} ` : ""}${item.name}`),
    recipeInstructions: (recipe.recipe_instructions ?? []).map((item, index) => ({
      "@type": "HowToStep", position: index + 1, text: item.instruction,
    })),
    isBasedOn: recipe.recipe_source_metadata?.[0]?.source_url,
  };
  const safeJsonLd = JSON.stringify(structuredData).replace(/</g, "\\u003c");

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd }} />
      <main className="min-h-screen px-5 py-8 sm:px-8 sm:py-12">
        <div className="mx-auto mb-6 flex max-w-5xl items-center justify-between">
          <Link href="/" className="text-sm font-semibold text-forest">Project Recipe</Link>
          {user ? <Link href="/cookbook" className="text-sm text-muted hover:text-ink">My cookbook</Link> : <Link href="/login" className="text-sm text-muted hover:text-ink">Sign in</Link>}
        </div>
        <RecipeView
          recipe={sortRecipeChildren(recipe)}
          owner={owner}
          favorite={Boolean(favorite && "data" in favorite && favorite.data)}
          collections={collections && "data" in collections ? collections.data ?? [] : []}
        />
        <footer className="mx-auto mt-10 max-w-5xl border-t border-line pt-5 text-xs text-muted">
          Recipes are shared by their cooks. Original source and creator attribution remain attached where known.
        </footer>
      </main>
    </>
  );
}
