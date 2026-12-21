import { redirect } from "next/navigation";
import { safeRedirectPath } from "@/lib/utils";
import { requireUser } from "@/lib/auth";

type Props = { searchParams: Promise<{ url?: string; text?: string; title?: string }> };

export default async function ShareTargetPage({ searchParams }: Props) {
  await requireUser("/share");
  const params = await searchParams;
  const shared = params.url || params.text || "";
  let url = "";
  try {
    const candidate = new URL(shared).toString();
    if (["http:", "https:"].includes(new URL(candidate).protocol)) url = candidate;
  } catch {
    const matched = shared.match(/https?:\/\/[^\s]+/i)?.[0];
    if (matched) url = matched;
  }
  const safeUrl = safeRedirectPath(url ? `/import?url=${encodeURIComponent(url)}` : "/import", "/import");
  redirect(safeUrl);
}
