import { NextResponse } from "next/server";
import { z } from "zod";
import { toDatabaseContent } from "@/app/api/recipes/route";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";
import { safeImportError } from "@/lib/importing/extract";
import { getVideoMaxBytes } from "@/lib/importing/media/config";
import type { VideoSourcePlatform } from "@/lib/importing/media/contracts";
import { extractRecipeFromVideo } from "@/lib/importing/media/gemini-video";
import { detectVideoMimeType, isSupportedVideoMimeType } from "@/lib/importing/media/validation";
import { detectSourcePlatform } from "@/lib/importing/platforms";
import { ImportError, validateImportUrl } from "@/lib/importing/safe-fetch";
import { RecipeInputSchema } from "@/lib/recipes/schema";

// Vercel Hobby supports up to 300 seconds with Fluid Compute.
export const maxDuration = 300;

const RequestSchema = z.object({
  storagePath: z.string().min(1).max(256),
  sourceUrl: z.string().url().max(2048).nullable().optional(),
}).strict();

function safeUploadPath(path: string, userId: string) {
  const filename = path.startsWith(`${userId}/`) ? path.slice(userId.length + 1) : "";
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:mp4|mov|webm|avi|flv)$/i.test(filename);
}

export async function POST(request: Request) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Sign in to analyze a video." } }, { status: 401 });

  let body: unknown;
  try {
    body = await readJsonBody(request, 4096);
  } catch (error) {
    return bodyErrorResponse(error) ?? NextResponse.json({ error: { message: "Send a valid video upload." } }, { status: 400 });
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success || !safeUploadPath(parsed.data?.storagePath ?? "", auth.user.id)) {
    return NextResponse.json({ error: { message: "Choose a valid video upload." } }, { status: 422 });
  }

  const { supabase, user } = auth;
  const storagePath = parsed.data.storagePath;
  let sourceUrl: string | null = null;
  let sourcePlatform: ReturnType<typeof detectSourcePlatform> | "upload" = "upload";
  try {
    if (parsed.data.sourceUrl) {
      sourceUrl = validateImportUrl(parsed.data.sourceUrl).toString();
      sourcePlatform = detectSourcePlatform(new URL(sourceUrl).hostname);
    }
  } catch {
    await supabase.storage.from("recipe-video-imports").remove([storagePath]);
    return NextResponse.json({ error: { message: "Use a valid public HTTP or HTTPS source link." } }, { status: 422 });
  }

  try {
    const { count, error: countError } = await supabase.from("recipe_import_jobs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    if (countError) {
      return NextResponse.json({ error: { message: "We couldn't start the video import. Try again shortly." } }, { status: 503 });
    }
    if ((count ?? 0) >= 20) {
      return NextResponse.json({ error: { message: "You've reached today's import limit. Try again tomorrow." } }, { status: 429 });
    }

    const { data: job, error: jobError } = await supabase.from("recipe_import_jobs")
      .insert({ user_id: user.id, source_url: sourceUrl, status: "processing" })
      .select("id").single();
    if (jobError || !job) {
      if (jobError?.code === "P0001" && jobError.message.includes("import_rate_limit")) {
        return NextResponse.json({ error: { message: "You've reached today's import limit. Try again tomorrow." } }, { status: 429 });
      }
      return NextResponse.json({ error: { message: "We couldn't start the video import. Try again shortly." } }, { status: 503 });
    }

    let recipeId: string | null = null;
    try {
      const { data: uploadedFile, error: downloadError } = await supabase.storage
        .from("recipe-video-imports").download(storagePath);
      if (downloadError || !uploadedFile) throw new ImportError("The uploaded video is no longer available. Upload it again.", "video_upload_missing");
      const maxBytes = getVideoMaxBytes();
      if (!uploadedFile.size || uploadedFile.size > maxBytes) {
        throw new ImportError("This video exceeds the current upload limit. Choose a smaller video.", "content_too_large");
      }
      const bytes = Buffer.from(await uploadedFile.arrayBuffer());
      if (bytes.length > maxBytes) throw new ImportError("This video exceeds the current upload limit. Choose a smaller video.", "content_too_large");
      const mimeType = detectVideoMimeType(bytes, uploadedFile.type || "application/octet-stream");
      if (!mimeType || !isSupportedVideoMimeType(mimeType)) {
        throw new ImportError("Use a supported MP4, MOV, WebM, AVI, or FLV video.", "unsupported_content");
      }

      const videoPlatform: VideoSourcePlatform = sourcePlatform === "website" ? "upload" : sourcePlatform;
      const result = await extractRecipeFromVideo({
        kind: "bytes",
        platform: videoPlatform,
        bytes,
        mimeType,
        metadata: { title: null, description: null, creatorName: null },
      });
      const input = RecipeInputSchema.parse({
        ...result.draft,
        notes: null,
        difficulty: null,
        sourceUrl,
        creatorName: null,
        attribution: null,
      });
      const { data: savedId, error: recipeError } = await supabase.rpc("save_recipe_content", {
        p_recipe_id: null,
        p_content: toDatabaseContent(input, result.status),
      });
      if (recipeError || !savedId) throw new Error(recipeError?.message ?? "Could not save the extracted recipe.");
      recipeId = savedId;

      const { error: sourceError } = await supabase.from("recipe_source_metadata").insert({
        recipe_id: recipeId,
        source_url: sourceUrl,
        canonical_url: sourceUrl,
        source_platform: sourcePlatform,
        source_title: null,
        creator_name: null,
        attribution: null,
      });
      if (sourceError) throw new Error(sourceError.message);

      const { error: jobUpdateError } = await supabase.from("recipe_import_jobs").update({
        recipe_id: recipeId,
        status: result.status,
        evidence: { ...result.evidence, videoMimeType: mimeType },
        finished_at: new Date().toISOString(),
      }).eq("id", job.id).eq("user_id", user.id);
      if (jobUpdateError) throw new Error(jobUpdateError.message);
      return NextResponse.json({ recipeId, status: result.status }, { status: 201 });
    } catch (error) {
      const safe = safeImportError(error);
      if (recipeId) {
        const { error: deleteError } = await supabase.from("recipes").delete().eq("id", recipeId).eq("owner_id", user.id);
        if (deleteError) console.error("Could not remove incomplete video import", { message: deleteError.message });
      }
      const { error: jobUpdateError } = await supabase.from("recipe_import_jobs").update({
        status: "failed",
        error_code: safe.code,
        error_message: safe.message,
        finished_at: new Date().toISOString(),
      }).eq("id", job.id).eq("user_id", user.id);
      if (jobUpdateError) console.error("Could not save video import failure", { message: jobUpdateError.message });
      return NextResponse.json({ error: safe }, { status: safe.code === "internal_error" ? 500 : 422 });
    }
  } finally {
    const { error } = await supabase.storage.from("recipe-video-imports").remove([storagePath]);
    if (error) console.warn("Temporary video cleanup failed", { message: error.message });
  }
}