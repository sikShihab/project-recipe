import { CollectionManager } from "@/components/collection-manager";
import { requireUser } from "@/lib/auth";

export default async function CollectionsPage() {
  const { supabase, user } = await requireUser("/collections");
  const { data, error } = await supabase.from("recipe_collections").select("*").eq("owner_id", user.id).order("name");
  if (error) throw new Error("Could not load collections.");
  return <div>
    <p className="text-xs font-semibold uppercase tracking-[.15em] text-forest">Put a few keepers together</p>
    <h1 className="editorial-title mt-2 text-4xl sm:text-5xl">Collections</h1>
    <p className="mt-2 max-w-xl text-sm leading-6 text-muted">Make shelves for the recipes you cook most, or the ones you want to try next.</p>
    <div className="mt-7"><CollectionManager initialCollections={data ?? []} /></div>
  </div>;
}
