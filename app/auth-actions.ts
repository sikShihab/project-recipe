"use server";

import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { safeRedirectPath } from "@/lib/utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type ActionResult = { error?: string; message?: string; redirect?: string };

function authError(message: string) {
  if (/invalid login credentials/i.test(message)) return "That email and password combination was not recognized.";
  if (/email not confirmed/i.test(message)) return "Please confirm your email before signing in.";
  if (/already registered|already exists/i.test(message)) return "An account with that email already exists. Try signing in instead.";
  if (/password/i.test(message) && /weak|short|least/i.test(message)) return "Choose a stronger password with at least eight characters.";
  return "We couldn't complete that request. Check your details and try again.";
}

export async function loginAction(formData: FormData): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Authentication is not configured yet. Add your Supabase URL and publishable key." };
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeRedirectPath(String(formData.get("next") ?? ""));
  if (!email || !password) return { error: "Enter your email and password." };
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: authError(error.message) };
  return { redirect: next };
}

export async function signUpAction(formData: FormData): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Authentication is not configured yet. Add your Supabase URL and publishable key." };
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8) return { error: "Use a password with at least eight characters." };
  if (password !== confirmPassword) return { error: "Those passwords do not match." };
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback?next=/dashboard` },
  });
  if (error) return { error: authError(error.message) };
  if (!data.session) return { message: "Check your inbox for a confirmation link to finish creating your account." };
  return { redirect: safeRedirectPath(String(formData.get("next") ?? "")) };
}

export async function resetPasswordAction(formData: FormData): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Authentication is not configured yet. Add your Supabase URL and publishable key." };
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Enter the email address for your account." };
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });
  if (error) return { error: authError(error.message) };
  return { message: "If an account exists for that address, a password reset link is on its way." };
}

export async function updatePasswordAction(formData: FormData): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Authentication is not configured yet. Add your Supabase URL and publishable key." };
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Use a password with at least eight characters." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: authError(error.message) };
  return { message: "Your password has been updated. You can now sign in with it." };
}

export async function googleSignInAction(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?setup=supabase");
  const next = safeRedirectPath(String(formData.get("next") ?? ""));
  const callback = `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(next)}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback, queryParams: { access_type: "offline", prompt: "consent" } },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) console.error("Could not sign out", { code: error.name });
  }
  redirect("/login");
}
