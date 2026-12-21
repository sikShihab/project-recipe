import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  return <><AuthForm mode="login" next={next} /><p className="mt-6 text-center text-sm text-muted">New to Project Recipe? <Link href="/signup" className="font-semibold text-forest underline underline-offset-4">Create an account</Link></p></>;
}
