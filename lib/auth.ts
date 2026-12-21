import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getCurrentUser() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) return null;
  return user;
}

export async function requireUser(nextPath = "/dashboard") {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect(`/login?next=${encodeURIComponent(nextPath)}&setup=supabase`);

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);

  return { supabase, user };
}
