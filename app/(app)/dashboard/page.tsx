import Link from "next/link";
import { ArrowRight, BookOpen, Heart, Sparkles } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { RecipeCard } from "@/components/recipe-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getOwnedRecipes } from "@/lib/recipes/data";

export default async function DashboardPage() {
  const { supabase, user } = await requireUser("/dashboard");
  const [recipes, recipeCount, favorites, collections] = await Promise.all([
    getOwnedRecipes(supabase, user.id).then((items) => items.slice(0, 3)),
    supabase.from("recipes").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
    supabase.from("recipe_favorites").select("recipe_id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("recipe_collections").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
  ]);
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const recent = recipes;
  const greetingName = profile?.display_name?.split(" ")[0] || user.user_metadata?.full_name?.split(" ")[0] || user.email?.split("@")[0] || "cook";

  return (
    <div className="space-y-10">
      <section className="flex flex-col justify-between gap-6 rounded-xl bg-[#e9ede4] p-6 sm:flex-row sm:items-end sm:p-9">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">A place for your next favorite</p>
          <h1 className="editorial-title mt-3 text-4xl sm:text-5xl">Good to see you, {greetingName}.</h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-muted">Your cookbook is coming together, one good meal at a time.</p>
        </div>
        <Link href="/import"><Button size="lg"><Sparkles size={16} /> Save a recipe</Button></Link>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat icon={BookOpen} label="In your cookbook" value={recipeCount.count ?? 0} href="/cookbook" />
        <Stat icon={Heart} label="Favorites" value={favorites.count ?? 0} href="/favorites" />
        <Stat icon={BookOpen} label="Collections" value={collections.count ?? 0} href="/collections" />
      </section>

      <section>
        <div className="mb-5 flex items-end justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">Recently saved</p><h2 className="editorial-title mt-1 text-3xl">Back on the menu</h2></div>
          {recipes.length > 0 && <Link href="/cookbook" className="flex items-center gap-1 text-sm font-medium text-forest">See all <ArrowRight size={15} /></Link>}
        </div>
        {recent.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{recent.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />)}</div> : <EmptyState />}
      </section>

      {(recipeCount.count ?? 0) > 0 && (
        <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div><h2 className="editorial-title text-2xl">A little something to organize?</h2><p className="mt-1 text-sm text-muted">Group your keepers into collections for weeknights, celebrations, and everything between.</p></div>
          <Link href="/collections"><Button variant="secondary">Browse collections <ArrowRight size={15} /></Button></Link>
        </section>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, href }: { icon: typeof BookOpen; label: string; value: number; href: string }) {
  return <Link href={href} className="flex items-center gap-4 rounded-lg border border-line bg-surface p-5 transition hover:border-[#c5cabb]">
    <span className="grid size-10 place-items-center rounded-full bg-forest-soft text-forest"><Icon size={18} /></span>
    <span><span className="block text-2xl font-semibold tabular-nums">{value}</span><span className="text-xs text-muted">{label}</span></span>
  </Link>;
}
