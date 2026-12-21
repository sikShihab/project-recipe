import Link from "next/link";
import { ArrowUpRight, BookOpen, Search } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="border-b border-line/80">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link href="/" className="focus-ring flex items-center gap-2.5" aria-label="Project Recipe home">
          <span className="grid size-9 place-items-center rounded-full bg-forest text-white"><BookOpen size={18} /></span>
          <span className="font-semibold tracking-tight">project recipe</span>
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-muted md:flex" aria-label="Main navigation">
          <Link className="hover:text-ink" href="/discover">Discover</Link>
          <Link className="hover:text-ink" href="/#how-it-works">How it works</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/discover" className="focus-ring grid size-10 place-items-center rounded-md hover:bg-white md:hidden" aria-label="Discover recipes">
            <Search size={18} />
          </Link>
          {user ? (
            <Link href="/dashboard"><Button size="sm">Open cookbook <ArrowUpRight size={15} /></Button></Link>
          ) : (
            <>
              <Link href="/login" className="hidden text-sm font-medium hover:text-forest sm:inline">Log in</Link>
              <Link href="/signup"><Button size="sm">Start your cookbook</Button></Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
