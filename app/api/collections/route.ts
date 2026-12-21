import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";

const CollectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000).nullable().optional(),
});

export async function GET() {
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to view collections." } }, { status: 401 });
    const { supabase, user } = auth;
    const { data, error } = await supabase.from("recipe_collections").select("*")
      .eq("owner_id", user.id).order("name");
    if (error) throw new Error(error.message);
    return NextResponse.json({ collections: data ?? [] });
  } catch (error) {
    console.error("Could not load collections", error);
    return NextResponse.json({ error: { message: "We couldn't load your collections." } }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to create collections." } }, { status: 401 });
    const { supabase, user } = auth;
    const parsed = CollectionSchema.safeParse(await readJsonBody(request, 16_384));
    if (!parsed.success) return NextResponse.json({ error: { message: "Enter a collection name under 80 characters." } }, { status: 422 });
    const { data, error } = await supabase.from("recipe_collections")
      .insert({ owner_id: user.id, ...parsed.data }).select("*").single();
    if (error) return NextResponse.json({ error: { message: "A collection with that name may already exist." } }, { status: 409 });
    return NextResponse.json({ collection: data }, { status: 201 });
  } catch (error) {
    const response = bodyErrorResponse(error);
    if (response) return response;
    console.error("Could not create collection", error);
    return NextResponse.json({ error: { message: "We couldn't create that collection." } }, { status: 500 });
  }
}
