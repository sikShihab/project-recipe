import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default function UpdatePasswordPage() {
  return <><AuthForm mode="update" /><p className="mt-6 text-center text-sm text-muted"><Link href="/login" className="underline underline-offset-4">Back to sign in</Link></p></>;
}
