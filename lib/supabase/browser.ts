"use client";

import { createBrowserClient } from "@supabase/ssr";
import { hasSupabaseConfig, requireSupabaseConfig } from "@/lib/env";

export function createSupabaseBrowserClient() {
  if (!hasSupabaseConfig) return null;
  const { url, key } = requireSupabaseConfig();
  return createBrowserClient(url, key);
}
