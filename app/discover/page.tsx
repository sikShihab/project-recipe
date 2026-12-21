import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { RecipeCard } from "@/components/recipe-card";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPublicRecipes } from "@/lib/recipes/data";

export const metadata: Metadata = {
  title: "Discover recipes",
  description: "Browse recipes shared by the Project Recipe community.",
  alternates: { canonical: "/discover" },
};

type Props = { searchParams: Promise<{ q?: string; page?: string }> };

export default async function DiscoverPage({ searchParams }: Props) {
  const { q = "", page: pageParam = "1" } = await searchParams;
  const page = Math.max(1, Math.min(400, Number(pageParam) || 1));
  const supabase = await createSupabaseServerClient();
  const pageSize = 24;
  const recipes = supabase ? await getPublicRecipes(supabase, q, pageSize, (page - 1) * pageSize) : [];
  return (
    <main className="min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-forest">Shared from one kitchen to another</p>
        <div className="mt-3 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div><h1 className="editorial-title text-4xl sm:text-6xl">Recipes to pass around.</h1><p className="mt-3 max-w-xl text-sm leading-6 text-muted">A small collection of recipes their cooks have chosen to share publicly.</p></div>
          <form className="flex w-full gap-2 md:max-w-sm">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={16} /><Input className="pl-9" name="q" defaultValue={q} placeholder="Search recipe titles" /></div>
            <Button type="submit" variant="secondary">Search</Button>
          </form>
        </div>
        {!supabase && <p className="mt-8 rounded-md border border-line bg-surface p-4 text-sm text-muted">Connect Supabase and apply the database migration to browse shared recipes.</p>}
        {recipes.length ? <>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{recipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} publicRecipe />)}</div>
          <nav className="mt-8 flex justify-between" aria-label="Recipe result pages">
            {page > 1 ? <Link href={`/discover?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page - 1) })}`}><Button variant="secondary">Previous page</Button></Link> : <span />}
            {recipes.length === pageSize && <Link href={`/discover?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page + 1) })}`}><Button variant="secondary">Next page</Button></Link>}
          </nav>
        </> : supabase ? <div className="mt-10 rounded-lg border border-dashed border-line bg-surface px-6 py-14 text-center"><h2 className="editorial-title text-2xl">No shared recipes yet</h2><p className="mt-2 text-sm text-muted">When cooks choose to publish, you’ll find their recipes here.</p><Link href="/signup" className="mt-4 inline-block text-sm font-semibold text-forest underline underline-offset-4">Start your own cookbook</Link></div> : null}
      </div>
    </main>
  );
}
