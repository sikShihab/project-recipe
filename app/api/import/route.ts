import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";
import { extractRecipeFromUrl, safeImportError } from "@/lib/importing/extract";
import { validateImportUrl } from "@/lib/importing/safe-fetch";

const RequestSchema = z.object({ url: z.string().min(1).max(2048) }).strict();

export async function POST(request: Request) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Please sign in to save a recipe." } }, { status: 401 });
  const { supabase, user } = auth;

  let body: unknown;
  try {
    body = await readJsonBody(request, 4096);
  } catch (error) {
    return bodyErrorResponse(error) ?? NextResponse.json({ error: { message: "Send a valid recipe link." } }, { status: 400 });
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: { message: "Enter a valid recipe link." } }, { status: 422 });

  const { count, error: countError } = await supabase.from("recipe_import_jobs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if (countError) {
    console.error("Import rate check failed", { message: countError.message });
    return NextResponse.json({ error: { message: "We couldn't start the import. Try again shortly." } }, { status: 503 });
  }
  if ((count ?? 0) >= 20) return NextResponse.json({ error: { message: "You've reached today's import limit. Try again tomorrow." } }, { status: 429 });

  let normalizedUrl: string;
  try {
    normalizedUrl = validateImportUrl(parsed.data.url).toString();
  } catch (error) {
    const safe = safeImportError(error);
    return NextResponse.json({ error: { message: safe.message, code: safe.code } }, { status: 422 });
  }

  const { data: job, error: jobError } = await supabase.from("recipe_import_jobs")
    .insert({ user_id: user.id, source_url: normalizedUrl, status: "processing" })
    .select("id").single();
  if (jobError || !job) {
    if (jobError?.code === "P0001" && jobError.message.includes("import_rate_limit")) {
      return NextResponse.json({ error: { message: "You've reached today's import limit. Try again tomorrow." } }, { status: 429 });
    }
    console.error("Could not create import job", { message: jobError?.message });
    return NextResponse.json({ error: { message: "We couldn't start the import. Try again shortly." } }, { status: 500 });
  }

  let recipeId: string | null = null;
  try {
    const result = await extractRecipeFromUrl(normalizedUrl);
    const importStatus = result.status;
    const recipeContent = {
      title: result.draft.title,
      description: result.draft.description,
      prep_time_minutes: result.draft.prepTimeMinutes,
      cook_time_minutes: result.draft.cookTimeMinutes,
      total_time_minutes: result.draft.totalTimeMinutes,
      servings: result.draft.servings,
      difficulty: null,
      cuisine: result.draft.cuisine,
      category: result.draft.category,
      dietary_labels: result.draft.dietaryLabels,
      tags: result.draft.tags,
      notes: null,
      import_status: importStatus,
      ingredients: result.draft.ingredients.map((item, position) => ({
        position, name: item.name, quantity: item.quantity, unit: item.unit,
        preparation: item.preparation, original_text: item.originalText, is_ambiguous: item.ambiguous,
      })),
      instructions: result.draft.instructions.map((item, position) => ({
        position, instruction: item.text, duration_minutes: item.durationMinutes, original_text: item.originalText,
      })),
    };
    const { data: createdRecipeId, error: recipeError } = await supabase.rpc("save_recipe_content", {
      p_recipe_id: null,
      p_content: recipeContent,
    });
    if (recipeError || !createdRecipeId) throw new Error(recipeError?.message ?? "Could not persist recipe.");
    recipeId = createdRecipeId;

    const { error: sourceError } = await supabase.from("recipe_source_metadata").insert({
      recipe_id: recipeId,
      source_url: normalizedUrl,
      canonical_url: result.finalUrl,
      source_platform: result.sourcePlatform,
      source_title: result.sourceTitle,
      creator_name: result.creatorName,
      attribution: result.attribution,
    });
    if (sourceError) throw new Error(sourceError.message);

    const { error: updateError } = await supabase.from("recipe_import_jobs").update({
      recipe_id: recipeId,
      status: importStatus,
      evidence: result.evidence,
      finished_at: new Date().toISOString(),
    }).eq("id", job.id).eq("user_id", user.id);
    if (updateError) throw new Error(updateError.message);
    return NextResponse.json({ recipeId, status: importStatus }, { status: 201 });
  } catch (error) {
    const safe = safeImportError(error);
    if (recipeId) {
      const { error: deleteError } = await supabase.from("recipes").delete()
        .eq("id", recipeId).eq("owner_id", user.id);
      if (deleteError) console.error("Could not remove incomplete imported draft", { message: deleteError.message });
    }
    const { error: updateError } = await supabase.from("recipe_import_jobs").update({
      status: "failed",
      error_code: safe.code,
      error_message: safe.message,
      finished_at: new Date().toISOString(),
    }).eq("id", job.id).eq("user_id", user.id);
    if (updateError) console.error("Could not save import error", { message: updateError.message });
    return NextResponse.json({ error: safe }, { status: safe.code === "internal_error" ? 500 : 422 });
  }
}
