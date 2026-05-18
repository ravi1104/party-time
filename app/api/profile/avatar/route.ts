import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getFirebaseStorage } from "@/lib/firebase";
import { upsertUserProfile } from "@/lib/user-profile-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const formData = await request.formData();
    const file = formData.get("image") as File | null;
    if (!file) return NextResponse.json({ error: "No image provided." }, { status: 400 });
    if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: "Only JPEG, PNG, WebP, and GIF images are allowed." }, { status: 400 });
    if (file.size > MAX_SIZE) return NextResponse.json({ error: "Avatar must be under 2MB." }, { status: 400 });

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    let avatarUrl = "";

    try {
      const bucket = getFirebaseStorage();
      const ext = file.type.split("/")[1] ?? "jpg";
      const safeMail = session.user.email.replace(/[^a-z0-9]/gi, "_");
      const path = `avatars/${safeMail}/avatar.${ext}`;
      await bucket.file(path).save(buffer, { contentType: file.type, public: true });
      const bucketName = process.env.FIREBASE_STORAGE_BUCKET!;
      avatarUrl = `https://storage.googleapis.com/${bucketName}/${path}`;
    } catch {
      if (file.size > 200_000) {
        return NextResponse.json({ error: "Avatar exceeds 200 KB for dev mode. Configure FIREBASE_STORAGE_BUCKET for larger avatars." }, { status: 400 });
      }
      avatarUrl = `data:${file.type};base64,${buffer.toString("base64")}`;
    }

    const profile = await upsertUserProfile(session.user.email, { avatarUrl });
    return NextResponse.json({ profile });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 500 });
  }
}
