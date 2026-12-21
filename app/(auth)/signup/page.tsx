import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

type Props = { searchParams: Promise<{ next?: string }> };

export default async function SignupPage({ searchParams }: Props) {
  const { next } = await searchParams;
  return <><AuthForm mode="signup" next={next} /><p className="mt-6 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-semibold text-forest underline underline-offset-4">Sign in</Link></p></>;
}
