import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/api-auth";
import { bodyErrorResponse, readJsonBody, sameOriginError } from "@/lib/api-body";

const ProfileSchema = z.object({ displayName: z.string().trim().max(80) }).strict();

export async function PATCH(request: Request) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const auth = await getApiUser();
  if (!auth) return NextResponse.json({ error: { message: "Sign in to update your profile." } }, { status: 401 });
  let json: unknown;
  try {
    json = await readJsonBody(request, 16_384);
  } catch (error) {
    return bodyErrorResponse(error) ?? NextResponse.json({ error: { message: "Send valid profile details." } }, { status: 400 });
  }
  const parsed = ProfileSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: { message: "Enter a display name under 80 characters." } }, { status: 422 });
  const { error } = await auth.supabase.from("profiles")
    .update({ display_name: parsed.data.displayName || null }).eq("id", auth.user.id);
  if (error) {
    console.error("Profile update failed", { message: error.message });
    return NextResponse.json({ error: { message: "We couldn't update your profile." } }, { status: 500 });
  }
  return NextResponse.json({ saved: true });
}
