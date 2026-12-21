"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { loginAction, signUpAction, resetPasswordAction, updatePasswordAction, googleSignInAction } from "@/app/auth-actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Mode = "login" | "signup" | "reset" | "update";

export function AuthForm({ mode, next = "/dashboard" }: { mode: Mode; next?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const data = new FormData(event.currentTarget);
    data.set("next", next);
    startTransition(async () => {
      const action = mode === "login" ? loginAction
        : mode === "signup" ? signUpAction
        : mode === "reset" ? resetPasswordAction
        : updatePasswordAction;
      const result = await action(data);
      if (result.error) setError(result.error);
      else if (result.message) setMessage(result.message);
      else if (result.redirect) {
        router.push(result.redirect);
        router.refresh();
      }
    });
  }

  const title = mode === "login" ? "Welcome back." : mode === "signup" ? "Make room for good food." : mode === "reset" ? "Reset your password." : "Choose a new password.";
  return (
    <div className="mx-auto w-full max-w-md">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">Your recipes, together</p>
      <h1 className="editorial-title mt-3 text-4xl">{title}</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        {mode === "login" ? "Sign in to pick up where you left off." : mode === "signup" ? "Start a private cookbook that is yours to keep." : mode === "reset" ? "We’ll send a secure reset link to your inbox." : "Use at least eight characters."}
      </p>
      {mode === "login" || mode === "signup" ? (
        <form action={googleSignInAction} className="mt-7">
          <input type="hidden" name="next" value={next} />
          <Button type="submit" variant="secondary" className="w-full">Continue with Google</Button>
        </form>
      ) : null}
      {mode === "login" || mode === "signup" ? <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div> : null}
      <form onSubmit={submit} className="space-y-4">
        {mode !== "update" && <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>}
        {(mode === "login" || mode === "signup" || mode === "update") && (
          <Field label={mode === "update" ? "New password" : "Password"}>
            <Input name="password" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} required />
          </Field>
        )}
        {mode === "signup" && <Field label="Confirm password"><Input name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required /></Field>}
        {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="rounded-md bg-forest-soft p-3 text-sm text-forest">{message}</p>}
        <Button className="w-full" size="lg" type="submit" disabled={pending}>
          {pending ? <LoaderCircle className="animate-spin" size={17} /> : null}
          {mode === "login" ? "Sign in" : mode === "signup" ? "Create your account" : mode === "reset" ? "Send reset link" : "Update password"}
          {!pending && <ArrowRight size={16} />}
        </Button>
      </form>
      {mode === "login" && <a className="mt-4 block text-center text-sm text-muted underline underline-offset-4 hover:text-ink" href="/reset-password">Forgot password?</a>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-2 text-sm font-medium">{label}{children}</label>;
}
