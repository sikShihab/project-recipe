import { ProfileForm } from "@/components/profile-form";
import { requireUser } from "@/lib/auth";

export default async function SettingsPage() {
  const { supabase, user } = await requireUser("/settings");
  const { data: profile, error } = await supabase.from("profiles").select("display_name,avatar_url").eq("id", user.id).maybeSingle();
  if (error) throw new Error("Could not load profile settings.");
  return <div>
    <p className="text-xs font-semibold uppercase tracking-[.15em] text-forest">Your account</p>
    <h1 className="editorial-title mt-2 text-4xl sm:text-5xl">Settings</h1>
    <p className="mt-2 text-sm text-muted">A few details about you and your cookbook.</p>
    <div className="mt-7"><ProfileForm initialName={profile?.display_name ?? ""} email={user.email ?? ""} /></div>
  </div>;
}
