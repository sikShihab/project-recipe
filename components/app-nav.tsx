import Link from "next/link";
import { BookHeart, BookOpen, Compass, CookingPot, FolderHeart, Heart, Settings, Sparkles } from "lucide-react";
import { signOutAction } from "@/app/auth-actions";
import { Button } from "@/components/ui/button";

const links = [
  { href: "/dashboard", label: "Today", icon: BookHeart },
  { href: "/cookbook", label: "My cookbook", icon: BookOpen },
  { href: "/favorites", label: "Favorites", icon: Heart },
  { href: "/collections", label: "Collections", icon: FolderHeart },
  { href: "/discover", label: "Discover", icon: Compass },
];

export function AppNav({ email }: { email: string }) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-line bg-[#f3f1e9] lg:min-h-screen lg:w-[248px] lg:border-b-0 lg:border-r">
      <Link href="/" className="flex h-[76px] items-center gap-2.5 px-5 sm:px-8 lg:px-7">
        <span className="grid size-9 place-items-center rounded-full bg-forest text-white"><CookingPot size={17} /></span>
        <span className="font-semibold tracking-tight">project recipe</span>
      </Link>
      <div className="px-5 pb-3 lg:px-4">
        <Link href="/import">
          <Button className="w-full justify-start"><Sparkles size={16} /> Save a recipe</Button>
        </Link>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-4 pb-3 lg:flex-col lg:px-3 lg:py-2" aria-label="Cookbook navigation">
        {links.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="focus-ring flex shrink-0 items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-white hover:text-ink"
          >
            <Icon size={17} strokeWidth={1.8} /> {label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto flex items-center justify-between border-t border-line p-3 lg:block lg:p-4">
        <Link href="/settings" className="flex items-center gap-2 rounded-md px-3 py-2.5 text-sm text-muted hover:bg-white hover:text-ink lg:gap-3">
          <Settings size={17} /> Settings
        </Link>
        <p className="hidden truncate px-3 pt-3 text-xs text-muted lg:block">{email}</p>
        <form action={signOutAction} className="lg:mt-2">
          <button className="focus-ring px-3 py-2 text-sm text-muted hover:text-ink">Sign out</button>
        </form>
      </div>
    </aside>
  );
}
