import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";

type Context = { params: Promise<{ id: string }> };
const UpdateSchema = z.object({ name: z.string().trim().min(1).max(80), description: z.string().trim().max(1000).nullable().optional() });

export async function PATCH(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to update collections." } }, { status: 401 });
    const { supabase, user } = auth;
    const parsed = UpdateSchema.safeParse(await readJsonBody(request, 16_384));
    if (!parsed.success) return NextResponse.json({ error: { message: "Enter a collection name under 80 characters." } }, { status: 422 });
    const { data, error } = await supabase.from("recipe_collections").update(parsed.data)
      .eq("id", id).eq("owner_id", user.id).select("*").maybeSingle();
    if (error || !data) return NextResponse.json({ error: { message: "We couldn't update that collection." } }, { status: 404 });
    return NextResponse.json({ collection: data });
  } catch (error) {
    const response = bodyErrorResponse(error);
    if (response) return response;
    console.error("Could not update collection", error);
    return NextResponse.json({ error: { message: "We couldn't update that collection." } }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to delete collections." } }, { status: 401 });
    const { supabase, user } = auth;
    const { error } = await supabase.from("recipe_collections").delete().eq("id", id).eq("owner_id", user.id);
    if (error) return NextResponse.json({ error: { message: "We couldn't delete that collection." } }, { status: 500 });
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Could not delete collection", error);
    return NextResponse.json({ error: { message: "We couldn't delete that collection." } }, { status: 500 });
  }
}
