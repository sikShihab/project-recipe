import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RecipeInputSchema } from "@/lib/recipes/schema";
import { getRecipe, getPublicRecipe } from "@/lib/recipes/data";
import { toDatabaseContent } from "@/app/api/recipes/route";
import { resolveRecipeImportStatus } from "@/lib/recipes/import-status";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: { message: "Recipe service is not configured." } }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  const recipe = user
    ? await getRecipe(supabase, id)
    : await getPublicRecipe(supabase, id);
  if (!recipe || (recipe.visibility !== "published" && recipe.owner_id !== user?.id)) {
    return NextResponse.json({ error: { message: "Recipe not found." } }, { status: 404 });
  }
  if (recipe.visibility === "published" && recipe.owner_id !== user?.id) {
    const publicRecipe = await getPublicRecipe(supabase, id);
    return publicRecipe
      ? NextResponse.json({ recipe: publicRecipe })
      : NextResponse.json({ error: { message: "Recipe not found." } }, { status: 404 });
  }
  return NextResponse.json({ recipe });
}

export async function PATCH(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  try {
    const { id } = await params;
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to edit this recipe." } }, { status: 401 });
    const { supabase, user } = auth;
    const input = RecipeInputSchema.safeParse(await readJsonBody(request));
    if (!input.success) return NextResponse.json({ error: { message: "Check the recipe details and try again." } }, { status: 422 });
    const current = await getRecipe(supabase, id);
    if (!current || current.owner_id !== user.id) return NextResponse.json({ error: { message: "Recipe not found." } }, { status: 404 });
    const importStatus = resolveRecipeImportStatus(
      current.import_status,
      input.data.ingredients.length,
      input.data.instructions.length,
    );
    const { data: savedId, error } = await supabase.rpc("save_recipe_content", {
      p_recipe_id: id,
      p_content: toDatabaseContent(input.data, importStatus),
    });
    if (error || !savedId) throw new Error(error?.message ?? "Recipe update failed.");

    if (input.data.sourceUrl) {
      const existing = input.data.sourceUrl;
      const { data: source } = await supabase.from("recipe_source_metadata")
        .select("id").eq("recipe_id", id).limit(1).maybeSingle();
      if (source?.id) {
        const { error: sourceError } = await supabase.from("recipe_source_metadata")
          .update({
            source_url: existing,
            canonical_url: existing,
            source_platform: new URL(existing).hostname,
            creator_name: input.data.creatorName,
            attribution: input.data.attribution,
          }).eq("id", source.id);
        if (sourceError) throw new Error(sourceError.message);
      } else {
        const { error: sourceError } = await supabase.from("recipe_source_metadata").insert({
          recipe_id: id,
          source_url: existing,
          source_platform: new URL(existing).hostname,
          creator_name: input.data.creatorName,
          attribution: input.data.attribution,
        });
        if (sourceError) throw new Error(sourceError.message);
      }
    }
    return NextResponse.json({ recipe: { id } });
  } catch (error) {
    const response = bodyErrorResponse(error);
    if (response) return response;
    console.error("Recipe update failed", { message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: { message: "We couldn't update that recipe." } }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Sign in to delete this recipe." } }, { status: 401 });
  const { supabase, user } = auth;
  const recipe = await getRecipe(supabase, id);
  if (!recipe || recipe.owner_id !== user.id) return NextResponse.json({ error: { message: "Recipe not found." } }, { status: 404 });
  const { error } = await supabase.from("recipes").delete().eq("id", id).eq("owner_id", user.id);
  if (error) {
    console.error("Recipe delete failed", { message: error.message });
    return NextResponse.json({ error: { message: "We couldn't delete that recipe." } }, { status: 500 });
  }
  if (recipe.image_path) {
    const { error: storageError } = await supabase.storage.from("recipe-images").remove([recipe.image_path]);
    if (storageError) console.warn("Recipe image cleanup failed", { message: storageError.message });
  }
  return new Response(null, { status: 204 });
}
