import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { getOwnedRecipes } from "@/lib/recipes/data";

export async function GET() {
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Sign in to view your recipes." } }, { status: 401 });
  try {
    const recipes = await getOwnedRecipes(auth.supabase, auth.user.id);
    return NextResponse.json({ items: recipes });
  } catch (error) {
    console.error("Owner recipe list failed", { message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: { message: "We couldn't load your recipes." } }, { status: 500 });
  }
}
