import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { RecipeCard } from "@/components/recipe-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth";
import { getOwnedRecipes } from "@/lib/recipes/data";

type Props = { searchParams: Promise<{ q?: string; category?: string; cuisine?: string; dietary?: string; sort?: string; favorites?: string; collection?: string; page?: string }> };

export default async function CookbookPage({ searchParams }: Props) {
  const params = await searchParams;
  const page = Math.max(1, Math.min(42, Number(params.page) || 1));
  const { supabase, user } = await requireUser("/cookbook");
  const allRecipes = await getOwnedRecipes(supabase, user.id);
  const favoriteResult = await supabase.from("recipe_favorites").select("recipe_id").eq("user_id", user.id);
  const favoriteIds = new Set((favoriteResult.data ?? []).map((item) => item.recipe_id));
  const collectionResult = await supabase.from("recipe_collections").select("id,name").eq("owner_id", user.id).order("name");
  const categories = [...new Set(allRecipes.map((item) => item.category).filter((value): value is string => Boolean(value)))].sort();
  const cuisines = [...new Set(allRecipes.map((item) => item.cuisine).filter((value): value is string => Boolean(value)))].sort();
  const dietaryLabels = [...new Set(allRecipes.flatMap((item) => item.dietary_labels))].sort();

  let recipes = allRecipes.filter((recipe) => {
    if (params.q) {
      const query = params.q.toLocaleLowerCase();
      const found = `${recipe.title ?? ""} ${recipe.description ?? ""} ${recipe.recipe_ingredients?.map((item) => item.name).join(" ") ?? ""}`.toLocaleLowerCase().includes(query);
      if (!found) return false;
    }
    if (params.category && recipe.category !== params.category) return false;
    if (params.cuisine && recipe.cuisine !== params.cuisine) return false;
    if (params.dietary && !recipe.dietary_labels.includes(params.dietary)) return false;
    if (params.favorites === "true" && !favoriteIds.has(recipe.id)) return false;
    return true;
  });
  if (params.collection) {
    const { data: membership } = await supabase.from("recipe_collection_items").select("recipe_id").eq("collection_id", params.collection);
    const ids = new Set((membership ?? []).map((item) => item.recipe_id));
    recipes = recipes.filter((recipe) => ids.has(recipe.id));
  }
  if (params.sort === "alphabetical") recipes.sort((a, b) => (a.title ?? "").localeCompare(b.title ?? ""));
  const matchingCount = recipes.length;
  const visibleRecipes = recipes.slice((page - 1) * 24, page * 24);

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-forest">The personal collection</p><h1 className="editorial-title mt-2 text-4xl sm:text-5xl">My cookbook</h1><p className="mt-2 text-sm text-muted">{allRecipes.length} {allRecipes.length === 1 ? "recipe" : "recipes"} saved privately or shared by you.</p></div>
        <Link href="/recipes/new"><Button>Add a recipe</Button></Link>
      </div>
      <form className="mb-6 grid gap-2 rounded-lg border border-line bg-surface p-3 sm:grid-cols-[1fr_repeat(5,auto)_auto] sm:items-center">
        <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={16} /><Input className="pl-9" name="q" defaultValue={params.q} placeholder="Search title or ingredient" /></div>
        <select name="category" defaultValue={params.category ?? ""} className="focus-ring min-h-10 rounded-md border border-line bg-surface px-2 text-xs"><option value="">All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select>
        <select name="cuisine" defaultValue={params.cuisine ?? ""} className="focus-ring min-h-10 rounded-md border border-line bg-surface px-2 text-xs"><option value="">All cuisines</option>{cuisines.map((cuisine) => <option key={cuisine}>{cuisine}</option>)}</select>
        <select name="dietary" defaultValue={params.dietary ?? ""} className="focus-ring min-h-10 rounded-md border border-line bg-surface px-2 text-xs"><option value="">All diets</option>{dietaryLabels.map((label) => <option key={label}>{label}</option>)}</select>
        <select name="collection" defaultValue={params.collection ?? ""} className="focus-ring min-h-10 rounded-md border border-line bg-surface px-2 text-xs"><option value="">All collections</option>{(collectionResult.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <select name="sort" defaultValue={params.sort ?? ""} className="focus-ring min-h-10 rounded-md border border-line bg-surface px-2 text-xs"><option value="">Recently added</option><option value="alphabetical">Alphabetical</option></select>
        <Button type="submit" variant="secondary" size="sm"><SlidersHorizontal size={14} /> Filter</Button>
      </form>
      <div className="mb-5 flex gap-2">
        <Link href={params.favorites === "true" ? "/cookbook" : "/cookbook?favorites=true"}><Button size="sm" variant={params.favorites === "true" ? "primary" : "secondary"}>Favorites only</Button></Link>
        {(params.q || params.category || params.cuisine || params.dietary || params.collection || params.favorites) && <Link href="/cookbook" className="self-center text-xs text-muted underline underline-offset-4">Clear filters</Link>}
      </div>
      {visibleRecipes.length ? <>
        <p className="mb-3 text-xs text-muted">Showing {(page - 1) * 24 + 1}–{Math.min(page * 24, matchingCount)} of {matchingCount}</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visibleRecipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} favorite={favoriteIds.has(recipe.id)} />)}</div>
        <nav className="mt-8 flex justify-between" aria-label="Cookbook result pages">
          {page > 1 ? <Link href={cookbookPageHref(params, page - 1)}><Button variant="secondary">Previous page</Button></Link> : <span />}
          {page * 24 < matchingCount && <Link href={cookbookPageHref(params, page + 1)}><Button variant="secondary">Next page</Button></Link>}
        </nav>
      </> : allRecipes.length ? <EmptyState title="No recipes match those filters" description="Try another search or clear a filter to see more of your collection." action={false} /> : <EmptyState />}
    </div>
  );
}

function cookbookPageHref(params: Record<string, string | undefined>, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value && key !== "page") query.set(key, value);
  query.set("page", String(page));
  return `/cookbook?${query}`;
}
