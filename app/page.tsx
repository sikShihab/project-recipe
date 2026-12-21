import Link from "next/link";
import { ArrowDown, ArrowRight, BookOpen, Check, Globe2, LockKeyhole, Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

const principles = [
  { icon: Sparkles, title: "Keep the good bits", text: "Save a link and let us find the recipe. Review it, fill in gaps, and keep the original source close." },
  { icon: LockKeyhole, title: "Yours before it’s shared", text: "Every recipe starts in your private cookbook. Publishing is always a choice you make." },
  { icon: Globe2, title: "From around the web", text: "Bring recipes from blogs and accessible social posts together, with a manual path when a source is closed." },
];

export default function HomePage() {
  return (
    <main>
      <SiteHeader />
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-20 pt-16 sm:px-8 sm:pt-24 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:pb-28">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1.5 text-xs font-medium text-forest"><Sparkles size={14} /> A home for recipes worth keeping</p>
          <h1 className="editorial-title mt-7 max-w-2xl text-5xl leading-[1.05] sm:text-6xl lg:text-7xl">A little less scrolling. <span className="text-forest">A lot more savoring.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">Keep the recipes you find, from familiar food blogs to public social posts. Make each one yours, then cook from a calmer, more personal collection.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup"><Button size="lg">Start your cookbook <ArrowRight size={17} /></Button></Link>
            <Link href="/discover"><Button size="lg" variant="secondary">Explore recipes</Button></Link>
          </div>
          <p className="mt-4 text-xs text-muted">Free to start · Private by default · No recipe is published without you</p>
        </div>
        <div className="relative mx-auto w-full max-w-[540px]">
          <div className="absolute -left-7 top-16 hidden size-24 rounded-full bg-[#e6e9da] lg:block" />
          <div className="absolute -right-4 bottom-8 hidden size-28 rounded-full bg-[#f0dfd1] lg:block" />
          <div className="relative overflow-hidden rounded-xl border border-[#dedbce] bg-[#eee8dc] p-5 shadow-[0_24px_70px_-45px_rgba(47,54,42,.35)] sm:p-8">
            <div className="flex items-center justify-between border-b border-[#d6d1c5] pb-4">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-forest">Your Sunday table</span>
              <BookOpen size={17} className="text-forest" />
            </div>
            <div className="mt-5 grid grid-cols-[1fr_.8fr] gap-3">
              <div className="relative col-span-2 overflow-hidden rounded-md bg-[#d7dfd1] p-5 sm:col-span-1 sm:row-span-2 sm:p-6">
                <div className="absolute -right-4 -top-5 size-28 rounded-full border-[14px] border-[#f4d0a6]/80" />
                <div className="absolute right-8 top-8 size-16 rounded-full bg-[#c87343]/75 blur-[1px]" />
                <div className="absolute -bottom-5 left-8 h-20 w-40 rotate-12 rounded-[50%] bg-[#6b8b5a]/75" />
                <div className="absolute bottom-8 left-4 h-16 w-40 -rotate-6 rounded-[50%] bg-[#f4e3bf]/90" />
                <p className="relative mt-20 max-w-[210px] text-sm font-medium leading-6 text-forest">A slow Sunday sauce, saved just where you left it.</p>
              </div>
              <div className="rounded-md bg-[#fffdf7] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted">Your cookbook</p>
                <p className="editorial-title mt-2 text-3xl">Together,<br />over time.</p>
                <p className="mt-3 flex items-center gap-1 text-[11px] text-forest"><Check size={13} /> Private until shared</p>
              </div>
              <div className="rounded-md bg-[#355744] p-4 text-white">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-white/70">A recipe note</p>
                <p className="editorial-title mt-2 text-xl leading-6">“Use the big pot.”</p>
                <p className="mt-3 text-[11px] text-white/70">Your notes stay yours.</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between rounded-md border border-[#d6d1c5] bg-[#f8f5ed] px-4 py-3 text-xs">
              <span className="flex items-center gap-2 text-muted"><span className="size-2 rounded-full bg-[#729178]" /> Import draft · needs your review</span><ArrowDown size={14} className="text-forest" />
            </div>
          </div>
        </div>
      </section>
      <section id="how-it-works" className="border-y border-line bg-[#efeee6]">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">A kitchen shelf for the internet</p>
            <h2 className="editorial-title mt-3 text-4xl sm:text-5xl">Keep the recipe.<br />Lose the rabbit hole.</h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {principles.map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-lg border border-line bg-surface p-6">
                <Icon size={20} className="text-forest" />
                <h3 className="editorial-title mt-5 text-2xl">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <footer className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <span>© {new Date().getFullYear()} Project Recipe</span>
        <div className="flex gap-5"><Link href="/discover" className="hover:text-ink">Discover</Link><Link href="/login" className="hover:text-ink">Sign in</Link></div>
      </footer>
    </main>
  );
}
