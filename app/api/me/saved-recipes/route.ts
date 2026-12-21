import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { getPublicRecipe } from "@/lib/recipes/data";

export async function GET() {
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Sign in to view saved recipes." } }, { status: 401 });
  const { data: saved, error } = await auth.supabase.from("recipe_favorites").select("recipe_id")
    .eq("user_id", auth.user.id).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: { message: "We couldn't load saved recipes." } }, { status: 500 });
  const recipes = await Promise.all((saved ?? []).map((item) => getPublicRecipe(auth.supabase, item.recipe_id)));
  return NextResponse.json({ items: recipes.filter(Boolean) });
}
