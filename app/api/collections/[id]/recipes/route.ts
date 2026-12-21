import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";

type Context = { params: Promise<{ id: string }> };
const MembershipSchema = z.object({ recipeId: z.string().uuid() });

export async function POST(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to add recipes to collections." } }, { status: 401 });
    const { supabase } = auth;
    const parsed = MembershipSchema.safeParse(await readJsonBody(request, 4096));
    if (!parsed.success) return NextResponse.json({ error: { message: "Choose a valid recipe." } }, { status: 422 });
    const { error } = await supabase.from("recipe_collection_items").upsert(
      { collection_id: id, recipe_id: parsed.data.recipeId },
      { onConflict: "collection_id,recipe_id", ignoreDuplicates: true },
    );
    if (error) return NextResponse.json({ error: { message: "The collection or recipe is not available." } }, { status: 404 });
    return NextResponse.json({ saved: true });
  } catch (error) {
    const response = bodyErrorResponse(error);
    if (response) return response;
    console.error("Could not add recipe to collection", error);
    return NextResponse.json({ error: { message: "We couldn't add that recipe." } }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to edit collections." } }, { status: 401 });
    const { supabase } = auth;
    const parsed = MembershipSchema.safeParse(await readJsonBody(request, 4096));
    if (!parsed.success) return NextResponse.json({ error: { message: "Choose a valid recipe." } }, { status: 422 });
    const { error } = await supabase.from("recipe_collection_items")
      .delete().eq("collection_id", id).eq("recipe_id", parsed.data.recipeId);
    if (error) throw new Error(error.message);
    return NextResponse.json({ saved: false });
  } catch (error) {
    const response = bodyErrorResponse(error);
    if (response) return response;
    console.error("Could not remove recipe from collection", error);
    return NextResponse.json({ error: { message: "We couldn't remove that recipe." } }, { status: 500 });
  }
}
