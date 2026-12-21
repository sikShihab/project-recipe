import Link from "next/link";

export default function OfflinePage() {
  return <main className="grid min-h-screen place-items-center px-5">
    <div className="max-w-lg text-center">
      <p className="text-xs font-semibold uppercase tracking-[.15em] text-forest">Offline</p>
      <h1 className="editorial-title mt-3 text-4xl">Your cookbook needs a connection.</h1>
      <p className="mt-3 text-sm leading-6 text-muted">Project Recipe keeps personal recipe data online for privacy. Reconnect to load or update your cookbook.</p>
      <Link href="/" className="mt-5 inline-block text-sm font-semibold text-forest underline underline-offset-4">Try again</Link>
    </div>
  </main>;
}
