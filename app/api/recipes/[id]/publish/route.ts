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
    if (!auth) return NextResponse.json({ error: { message: "Sign in to publish this recipe." } }, { status: 401 });
    const { supabase } = auth;
    const { data, error } = await supabase.rpc("publish_recipe", { p_recipe_id: id });
    if (error) return NextResponse.json({ error: { message: "Check that you own this recipe and add a title before publishing." } }, { status: 422 });
    return NextResponse.json({ recipe: data });
  } catch (error) {
    console.error("Could not publish recipe", error);
    return NextResponse.json({ error: { message: "We couldn't publish that recipe." } }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const { id } = await params;
  try {
    const auth = await getApiUser();
    if (!auth) return NextResponse.json({ error: { message: "Sign in to make this recipe private." } }, { status: 401 });
    const { supabase } = auth;
    const { data, error } = await supabase.rpc("unpublish_recipe", { p_recipe_id: id });
    if (error) return NextResponse.json({ error: { message: "We couldn't make that recipe private." } }, { status: 404 });
    return NextResponse.json({ recipe: data });
  } catch (error) {
    console.error("Could not make recipe private", error);
    return NextResponse.json({ error: { message: "We couldn't make that recipe private." } }, { status: 500 });
  }
}
