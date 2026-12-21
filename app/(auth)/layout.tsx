import Link from "next/link";
import { BookOpen } from "lucide-react";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="min-h-screen bg-paper">
      <header className="mx-auto flex h-[76px] max-w-7xl items-center px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-full bg-forest text-white"><BookOpen size={17} /></span>
          <span className="font-semibold tracking-tight">project recipe</span>
        </Link>
      </header>
      <div className="grid min-h-[calc(100vh-76px)] place-items-center px-5 py-12">
        <div className="w-full max-w-md rounded-xl border border-line bg-surface p-6 shadow-sm sm:p-9">{children}</div>
      </div>
    </main>
  );
}
