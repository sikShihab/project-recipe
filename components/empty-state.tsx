import Link from "next/link";
import { BookOpen, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyState({
  title = "Your cookbook is ready",
  description = "Save a recipe from a link or write one down by hand. It stays private until you choose to share it.",
  action = true,
}: {
  title?: string;
  description?: string;
  action?: boolean;
}) {
  return (
    <div className="rounded-lg border border-dashed border-[#d7d4c8] bg-[#fbfaf6] px-6 py-14 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-forest-soft text-forest"><BookOpen size={21} /></span>
      <h2 className="editorial-title mt-5 text-2xl">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{description}</p>
      {action && <Link href="/import" className="mt-5 inline-block"><Button><Sparkles size={16} /> Save your first recipe</Button></Link>}
    </div>
  );
}
