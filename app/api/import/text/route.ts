import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";
import { extractRecipeFromText } from "@/lib/importing/extract";
import { validateImportUrl } from "@/lib/importing/safe-fetch";
import { RecipeInputSchema } from "@/lib/recipes/schema";

const RequestSchema = z.object({
  text: z.string().trim().min(1).max(20_000),
  title: z.string().trim().max(200).nullable().optional(),
  sourceUrl: z.string().url().max(2048).nullable().optional(),
}).strict();

export async function POST(request: Request) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Sign in to save a recipe." } }, { status: 401 });
  let body: unknown;
  try {
    body = await readJsonBody(request, 50_000);
  } catch (error) {
    return bodyErrorResponse(error) ?? NextResponse.json({ error: { message: "Send valid recipe text." } }, { status: 400 });
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: { message: "Paste recipe text under 20,000 characters." } }, { status: 422 });

  let sourceUrl: string | null = null;
  if (parsed.data.sourceUrl) {
    try { sourceUrl = validateImportUrl(parsed.data.sourceUrl).toString(); } catch { return NextResponse.json({ error: { message: "Use a public HTTP or HTTPS source link." } }, { status: 422 }); }
  }
  const { count, error: countError } = await auth.supabase.from("recipe_import_jobs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if (countError) return NextResponse.json({ error: { message: "We couldn't start the import. Try again shortly." } }, { status: 503 });
  if ((count ?? 0) >= 20) return NextResponse.json({ error: { message: "You've reached today's import limit. Try again tomorrow." } }, { status: 429 });

  const { data: job, error: jobError } = await auth.supabase.from("recipe_import_jobs")
    .insert({ user_id: auth.user.id, source_url: sourceUrl, status: "processing" })
    .select("id").single();
  if (jobError?.code === "P0001" && jobError.message.includes("import_rate_limit")) {
    return NextResponse.json({ error: { message: "You've reached today's import limit. Try again tomorrow." } }, { status: 429 });
  }
  if (jobError || !job) return NextResponse.json({ error: { message: "We couldn't start the import. Try again shortly." } }, { status: 503 });

  const result = await extractRecipeFromText(parsed.data.text, parsed.data.title ?? null);
  const content = {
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
    notes: parsed.data.text,
    import_status: result.status,
    ingredients: result.draft.ingredients.map((item, position) => ({
      position, name: item.name, quantity: item.quantity, unit: item.unit,
      preparation: item.preparation, original_text: item.originalText, is_ambiguous: item.ambiguous,
    })),
    instructions: result.draft.instructions.map((item, position) => ({
      position, instruction: item.text, duration_minutes: item.durationMinutes, original_text: item.originalText,
    })),
  };
  const validated = RecipeInputSchema.safeParse({
    ...result.draft,
    notes: parsed.data.text,
    difficulty: null,
    sourceUrl,
    creatorName: null,
    attribution: null,
  });
  if (!validated.success) {
    const { error } = await auth.supabase.from("recipe_import_jobs").update({
      status: "failed",
      error_code: "invalid_extraction",
      error_message: "We couldn't prepare that recipe draft.",
      finished_at: new Date().toISOString(),
    }).eq("id", job.id).eq("user_id", auth.user.id);
    if (error) console.error("Could not save invalid pasted import status", { message: error.message });
    return NextResponse.json({ error: { message: "We couldn't prepare that recipe draft." } }, { status: 422 });
  }
  const { data: recipeId, error: recipeError } = await auth.supabase.rpc("save_recipe_content", {
    p_recipe_id: null,
    p_content: content,
  });
  if (recipeError || !recipeId) {
    await auth.supabase.from("recipe_import_jobs").update({
      status: "failed", error_code: "internal_error", error_message: "We couldn't save that draft.",
      finished_at: new Date().toISOString(),
    }).eq("id", job.id);
    return NextResponse.json({ error: { message: "We couldn't save that draft." } }, { status: 500 });
  }
  if (sourceUrl) {
    const { error } = await auth.supabase.from("recipe_source_metadata").insert({
      recipe_id: recipeId, source_url: sourceUrl, source_platform: new URL(sourceUrl).hostname,
    });
    if (error) {
      const { error: deleteError } = await auth.supabase.from("recipes").delete()
        .eq("id", recipeId).eq("owner_id", auth.user.id);
      if (deleteError) console.error("Could not remove draft after source persistence failure", { message: deleteError.message });
      const { error: jobUpdateError } = await auth.supabase.from("recipe_import_jobs").update({
        status: "failed",
        error_code: "source_persistence_failed",
        error_message: "We couldn't attach the source attribution.",
        finished_at: new Date().toISOString(),
      }).eq("id", job.id).eq("user_id", auth.user.id);
      if (jobUpdateError) console.error("Could not save source persistence failure", { message: jobUpdateError.message });
      console.error("Could not attach pasted import source", { message: error.message });
      return NextResponse.json({ error: { message: "We couldn't attach the source attribution." } }, { status: 500 });
    }
  }
  const { error: jobUpdateError } = await auth.supabase.from("recipe_import_jobs").update({
    recipe_id: recipeId,
    status: result.status,
    evidence: { fields: result.evidence.fields, pastedTextRetainedInPrivateNotes: true },
    finished_at: new Date().toISOString(),
  }).eq("id", job.id).eq("user_id", auth.user.id);
  if (jobUpdateError) {
    console.error("Could not update pasted import job", { message: jobUpdateError.message });
    return NextResponse.json({ error: { message: "The recipe draft was saved, but its import status could not be recorded." }, recipeId }, { status: 503 });
  }
  return NextResponse.json({ recipeId, status: result.status }, { status: 201 });
}
