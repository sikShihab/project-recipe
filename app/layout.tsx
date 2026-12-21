import type { Metadata } from "next";
import { publicEnv } from "@/lib/env";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
  title: {
    default: "Project Recipe — your digital cookbook",
    template: "%s · Project Recipe",
  },
  description: "Save, organize, and cook recipes from around the web.",
  applicationName: "Project Recipe",
  icons: { icon: "/icon.svg" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Project Recipe", statusBarStyle: "default" },
  openGraph: {
    type: "website",
    siteName: "Project Recipe",
    title: "Project Recipe — your digital cookbook",
    description: "A thoughtful home for recipes worth keeping.",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}<ServiceWorker /></body>
    </html>
  );
}
