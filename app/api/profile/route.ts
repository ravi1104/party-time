import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getUserProfile, upsertUserProfile } from "@/lib/user-profile-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const profile = await getUserProfile(session.user.email);
  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const body = (await request.json().catch(() => ({}))) as { displayName?: string | null; decoratorEmoji?: string | null };
    const profile = await upsertUserProfile(session.user.email, body);
    return NextResponse.json({ profile });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Update failed." }, { status: 400 });
  }
}
