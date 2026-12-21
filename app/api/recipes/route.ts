import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RecipeInputSchema } from "@/lib/recipes/schema";
import { getPublicRecipes } from "@/lib/recipes/data";

function toDatabaseContent(input: ReturnType<typeof RecipeInputSchema.parse>, importStatus = "not_imported") {
  return {
    title: input.title,
    description: input.description,
    prep_time_minutes: input.prepTimeMinutes,
    cook_time_minutes: input.cookTimeMinutes,
    total_time_minutes: input.totalTimeMinutes,
    servings: input.servings,
    difficulty: input.difficulty,
    cuisine: input.cuisine,
    category: input.category,
    dietary_labels: input.dietaryLabels,
    tags: input.tags,
    notes: input.notes,
    import_status: importStatus,
    ingredients: input.ingredients.map((item, position) => ({
      position, name: item.name, quantity: item.quantity, unit: item.unit,
      preparation: item.preparation, original_text: item.originalText, is_ambiguous: item.ambiguous,
    })),
    instructions: input.instructions.map((item, position) => ({
      position, instruction: item.text, duration_minutes: item.durationMinutes, original_text: item.originalText,
    })),
  };
}

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: { message: "Public recipe search is not configured." } }, { status: 503 });
    const url = new URL(request.url);
    const query = url.searchParams.get("q") ?? "";
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 24));
    const offset = Math.min(10_000, Math.max(0, Number(url.searchParams.get("offset")) || 0));
    const recipes = await getPublicRecipes(supabase, query, limit, offset);
    return NextResponse.json({ items: recipes, nextCursor: recipes.length === limit ? String(offset + limit) : null });
  } catch (error) {
    console.error("Recipe list failed", { message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: { message: "We couldn't load public recipes." } }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to save a recipe." } }, { status: 401 });
    const { supabase, user } = auth;
    const body = await readJsonBody(request);
    const parsed = RecipeInputSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: { message: "Check the recipe details and try again." } }, { status: 422 });
    if (!parsed.data.title) return NextResponse.json({ error: { message: "Add a title to save a hand-written recipe." } }, { status: 422 });
    const { data: id, error } = await supabase.rpc("save_recipe_content", {
      p_recipe_id: null,
      p_content: toDatabaseContent(parsed.data),
    });
    if (error || !id) throw new Error(error?.message ?? "No recipe ID returned.");
    if (parsed.data.sourceUrl) {
      const { error: sourceError } = await supabase.from("recipe_source_metadata").insert({
        recipe_id: id,
        source_url: parsed.data.sourceUrl,
        source_platform: new URL(parsed.data.sourceUrl).hostname,
        creator_name: parsed.data.creatorName,
        attribution: parsed.data.attribution,
      });
      if (sourceError) {
        await supabase.from("recipes").delete().eq("id", id).eq("owner_id", user.id);
        throw new Error(sourceError.message);
      }
    }
    return NextResponse.json({ recipe: { id } }, { status: 201 });
  } catch (error) {
    const response = bodyErrorResponse(error);
    if (response) return response;
    console.error("Recipe create failed", { message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: { message: "We couldn't save that recipe." } }, { status: 500 });
  }
}

export { toDatabaseContent };
