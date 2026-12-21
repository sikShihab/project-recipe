import Link from "next/link";
import { Clock3, Heart } from "lucide-react";
import type { RecipeRow } from "@/lib/recipes/data";
import { formatMinutes } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export function RecipeCard({ recipe, favorite = false, publicRecipe = false }: { recipe: RecipeRow; favorite?: boolean; publicRecipe?: boolean }) {
  const ingredientCount = recipe.recipe_ingredients?.length ?? 0;
  const href = publicRecipe ? `/r/${recipe.id}` : `/recipes/${recipe.id}`;
  return (
    <article className="group min-w-0">
      <Link href={href} className="focus-ring block overflow-hidden rounded-lg border border-line bg-surface">
        <div className="relative aspect-[4/3] overflow-hidden bg-[#e8e4d7]">
          {recipe.image_path ? (
            // External/Storage paths are not configured as public image sources yet.
            <div className="grid h-full place-items-center bg-gradient-to-br from-[#e7e8d8] to-[#d6dfd0] text-forest">
              <span className="editorial-title text-5xl">{recipe.title?.charAt(0) ?? "R"}</span>
            </div>
          ) : (
            <div className="grid h-full place-items-center bg-gradient-to-br from-[#e9e7da] via-[#f2eadc] to-[#d8e0d1]">
              <span className="editorial-title text-5xl text-forest/70">{recipe.title?.charAt(0) ?? "R"}</span>
            </div>
          )}
          {favorite && <span className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/90 text-clay"><Heart size={17} fill="currentColor" /></span>}
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex min-h-5 items-center gap-2">
            {recipe.category && <Badge>{recipe.category}</Badge>}
            {recipe.visibility === "draft" && <span className="text-xs text-muted">Private draft</span>}
          </div>
          <h3 className="editorial-title mt-3 line-clamp-2 text-[1.4rem] leading-tight group-hover:text-forest">{recipe.title || "Untitled recipe"}</h3>
          {recipe.description && <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">{recipe.description}</p>}
          <div className="mt-4 flex items-center gap-4 text-xs text-muted">
            {formatMinutes(recipe.total_time_minutes) && <span className="flex items-center gap-1.5"><Clock3 size={14} />{formatMinutes(recipe.total_time_minutes)}</span>}
            {ingredientCount > 0 && <span>{ingredientCount} ingredients</span>}
          </div>
        </div>
      </Link>
    </article>
  );
}
