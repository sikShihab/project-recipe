import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readRequestBytes, sameOriginError } from "@/lib/api-body";
import { getRecipe, getPublicRecipe } from "@/lib/recipes/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };
const maxImageBytes = 5 * 1024 * 1024;
const extensions = new Map([
  ["image/jpeg", { extension: "jpg", signature: (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ["image/png", { extension: "png", signature: (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 }],
  ["image/webp", { extension: "webp", signature: (bytes: Uint8Array) => String.fromCharCode(...bytes.slice(8, 12)) === "WEBP" }],
]);

export async function POST(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Sign in to add a recipe photo." } }, { status: 401 });
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxImageBytes + 65_536) return NextResponse.json({ error: { message: "Choose an image under 5 MB." } }, { status: 413 });
  const recipe = await getRecipe(auth.supabase, id);
  if (!recipe || recipe.owner_id !== auth.user.id) return NextResponse.json({ error: { message: "Recipe not found." } }, { status: 404 });
  let form: FormData;
  try {
    const body = await readRequestBytes(request, maxImageBytes + 65_536);
    const bodyBuffer = new ArrayBuffer(body.byteLength);
    new Uint8Array(bodyBuffer).set(body);
    form = await new Response(bodyBuffer, { headers: request.headers }).formData();
  } catch (error) {
    return bodyErrorResponse(error) ?? NextResponse.json({ error: { message: "Choose an image file." } }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > maxImageBytes) {
    return NextResponse.json({ error: { message: "Choose an image under 5 MB." } }, { status: 422 });
  }
  const type = extensions.get(file.type);
  if (!type) return NextResponse.json({ error: { message: "Use a JPEG, PNG, or WebP image." } }, { status: 415 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!type.signature(bytes)) return NextResponse.json({ error: { message: "That file does not appear to be a valid image." } }, { status: 415 });

  const objectPath = `${auth.user.id}/${id}/${randomUUID()}.${type.extension}`;
  const { error: uploadError } = await auth.supabase.storage.from("recipe-images")
    .upload(objectPath, bytes, { contentType: file.type, cacheControl: "3600", upsert: false });
  if (uploadError) {
    console.error("Recipe image upload failed", { message: uploadError.message });
    return NextResponse.json({ error: { message: "We couldn't upload that image." } }, { status: 500 });
  }
  const { error: updateError } = await auth.supabase.from("recipes")
    .update({ image_path: objectPath }).eq("id", id).eq("owner_id", auth.user.id);
  if (updateError) {
    await auth.supabase.storage.from("recipe-images").remove([objectPath]);
    console.error("Recipe image reference update failed", { message: updateError.message });
    return NextResponse.json({ error: { message: "We couldn't attach that image to the recipe." } }, { status: 500 });
  }
  if (recipe.image_path) {
    const { error } = await auth.supabase.storage.from("recipe-images").remove([recipe.image_path]);
    if (error) console.warn("Previous recipe image cleanup failed", { message: error.message });
  }
  return NextResponse.json({ imageUrl: `/api/recipes/${id}/image` });
}

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return new Response("Storage is not configured.", { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  const recipe = user ? await getRecipe(supabase, id) : await getPublicRecipe(supabase, id);
  if (!recipe || (recipe.visibility !== "published" && recipe.owner_id !== user?.id) || !recipe.image_path) {
    return new Response("Image not found.", { status: 404 });
  }
  const { data, error } = await supabase.storage.from("recipe-images").createSignedUrl(recipe.image_path, 300);
  if (error || !data?.signedUrl) return new Response("Image unavailable.", { status: 404 });
  return NextResponse.redirect(data.signedUrl, {
    status: 302,
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
