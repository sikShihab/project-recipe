import type { SupabaseClient } from "@supabase/supabase-js";

export type RecipeRow = {
  id: string;
  owner_id: string;
  title: string | null;
  description: string | null;
  image_path: string | null;
  prep_time_minutes: number | null;
  cook_time_minutes: number | null;
  total_time_minutes: number | null;
  servings: number | null;
  difficulty: "easy" | "medium" | "hard" | null;
  cuisine: string | null;
  category: string | null;
  dietary_labels: string[];
  tags: string[];
  visibility: "draft" | "published";
  published_at: string | null;
  import_status: string;
  created_at: string;
  updated_at: string;
  recipe_ingredients?: Array<{
    id: string;
    position: number;
    name: string;
    quantity: number | null;
    unit: string | null;
    preparation: string | null;
    original_text: string | null;
    is_ambiguous: boolean;
  }>;
  recipe_instructions?: Array<{
    id: string;
    position: number;
    instruction: string;
    duration_minutes: number | null;
  }>;
  recipe_source_metadata?: Array<{
    id: string;
    source_url: string | null;
    canonical_url: string | null;
    source_platform: string | null;
    source_title: string | null;
    creator_name: string | null;
    attribution: string | null;
  }>;
  recipe_private_notes?: Array<{ notes: string }>;
};

const recipeSelect = `
  *,
  recipe_ingredients(id, position, name, quantity, unit, preparation, original_text, is_ambiguous),
  recipe_instructions(id, position, instruction, duration_minutes),
  recipe_source_metadata(id, source_url, canonical_url, source_platform, source_title, creator_name, attribution),
  recipe_private_notes(notes)
`;
const publicRecipeSelect = `
  *,
  recipe_ingredients(id, position, name, quantity, unit, preparation, original_text, is_ambiguous),
  recipe_instructions(id, position, instruction, duration_minutes),
  recipe_source_metadata(id, source_url, canonical_url, source_platform, source_title, creator_name, attribution)
`;

export async function getRecipe(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase
    .from("recipes")
    .select(recipeSelect)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load recipe: ${error.message}`);
  return data as RecipeRow | null;
}

export async function getPublicRecipe(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase
    .from("recipes")
    .select(publicRecipeSelect)
    .eq("id", id)
    .eq("visibility", "published")
    .maybeSingle();
  if (error) throw new Error(`Could not load recipe: ${error.message}`);
  return data as RecipeRow | null;
}

export async function getOwnedRecipes(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("recipes")
    .select(recipeSelect)
    .eq("owner_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(`Could not load recipes: ${error.message}`);
  return (data ?? []) as RecipeRow[];
}

export async function getPublicRecipes(
  supabase: SupabaseClient,
  query = "",
  limit = 60,
  offset = 0,
): Promise<RecipeRow[]> {
  let request = supabase
    .from("recipes")
    .select(publicRecipeSelect)
    .eq("visibility", "published")
    .order("published_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (query.trim()) request = request.ilike("title", `%${query.trim().replace(/[%_]/g, "")}%`);
  const { data, error } = await request;
  if (error) throw new Error(`Could not load public recipes: ${error.message}`);
  return (data ?? []) as RecipeRow[];
}

export function sortRecipeChildren(recipe: RecipeRow): RecipeRow {
  return {
    ...recipe,
    recipe_ingredients: [...(recipe.recipe_ingredients ?? [])].sort((a, b) => a.position - b.position),
    recipe_instructions: [...(recipe.recipe_instructions ?? [])].sort((a, b) => a.position - b.position),
  };
}
