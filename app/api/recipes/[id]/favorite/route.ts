import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { sameOriginError } from "@/lib/api-body";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to save favorites." } }, { status: 401 });
    const { supabase, user } = auth;
    const { error } = await supabase.from("recipe_favorites").upsert(
      { user_id: user.id, recipe_id: id },
      { onConflict: "user_id,recipe_id", ignoreDuplicates: true },
    );
    if (error) return NextResponse.json({ error: { message: "This recipe may no longer be available." } }, { status: 404 });
    return NextResponse.json({ favorite: true });
  } catch (error) {
    console.error("Could not save recipe favorite", error);
    return NextResponse.json({ error: { message: "We couldn't save that favorite." } }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to manage favorites." } }, { status: 401 });
    const { supabase, user } = auth;
    const { error } = await supabase.from("recipe_favorites").delete()
      .eq("user_id", user.id).eq("recipe_id", id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ favorite: false });
  } catch (error) {
    console.error("Could not remove recipe favorite", error);
    return NextResponse.json({ error: { message: "We couldn't remove that favorite." } }, { status: 500 });
  }
}
