import { type NextRequest, NextResponse } from "next/server";
import { createUser, getReadableAuthError } from "@/lib/auth-store";
import { ensureKnownFamilyForUser } from "@/lib/social-store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as unknown;
    const user = await createUser(body as Parameters<typeof createUser>[0]);
    await ensureKnownFamilyForUser(user.name, user.city);
    return NextResponse.json({ user });
  } catch (error) {
    return NextResponse.json({ error: getReadableAuthError(error) }, { status: 400 });
  }
}
