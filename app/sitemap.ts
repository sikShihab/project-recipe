import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv.NEXT_PUBLIC_APP_URL;
  const pages: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/discover`, changeFrequency: "daily", priority: 0.7 },
  ];
  const supabase = await createSupabaseServerClient();
  if (!supabase) return pages;
  const { data, error } = await supabase.from("recipes").select("id,published_at")
    .eq("visibility", "published").order("published_at", { ascending: false }).limit(5000);
  if (error) {
    console.error("Sitemap recipe query failed", { message: error.message });
    return pages;
  }
  return pages.concat((data ?? []).map((recipe) => ({
    url: `${base}/r/${recipe.id}`,
    lastModified: recipe.published_at ?? undefined,
    changeFrequency: "monthly",
    priority: 0.6,
  })));
}
