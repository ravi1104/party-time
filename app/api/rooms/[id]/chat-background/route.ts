import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getFirebaseStorage } from "@/lib/firebase";
import { getRoomAccess, getRoomDetails, normalizeRoomId, updateRoomChatBackgroundImages } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

type BgRouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: BgRouteContext) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const { id } = await context.params;
    const roomId = normalizeRoomId(id);
    const access = await getRoomAccess(roomId, session.user.id ?? "");
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    const current = await getRoomDetails(roomId);

    const formData = await request.formData();
    const file = formData.get("image") as File | null;
    if (!file) return NextResponse.json({ error: "No image provided." }, { status: 400 });
    if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: "Only JPEG, PNG, WebP, and GIF images are allowed." }, { status: 400 });
    if (file.size > MAX_SIZE) return NextResponse.json({ error: "Image must be under 5MB." }, { status: 400 });

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    let imageUrl = "";

    let storageError: unknown;
    try {
      const bucket = getFirebaseStorage();
      const ext = file.type.split("/")[1] ?? "jpg";
      const path = "rooms/" + roomId + "/chat-bg-" + crypto.randomUUID() + "." + ext;
      const fileRef = bucket.file(path);
      await fileRef.save(buffer, { contentType: file.type, public: true });
      const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
      imageUrl = "https://storage.googleapis.com/" + bucketName + "/" + path;
    } catch (err) {
      storageError = err;
    }

    if (!imageUrl) {
      if (file.size > 300_000) {
        return NextResponse.json(
          { error: "Image exceeds 300 KB. Set FIREBASE_STORAGE_BUCKET in your environment to support larger backgrounds." },
          { status: 400 }
        );
      }
      void storageError;
      const base64 = buffer.toString("base64");
      imageUrl = "data:" + file.type + ";base64," + base64;
    }

    const newImages = [...(current.chatBackgroundImages ?? []), imageUrl];
    const { room, removedImages } = await updateRoomChatBackgroundImages(roomId, newImages, imageUrl);

    if (removedImages.length > 0) {
      try {
        const bucket = getFirebaseStorage();
        await Promise.all(
          removedImages
            .filter((url) => url.startsWith("https://storage.googleapis.com/"))
            .map((url) => {
              const bucketName = url.replace("https://storage.googleapis.com/", "").split("/")[0];
              const filePath = url.replace("https://storage.googleapis.com/" + bucketName + "/", "");
              return bucket.file(filePath).delete().catch(() => {});
            })
        );
      } catch { /* ignore storage cleanup errors */ }
    }

    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: BgRouteContext) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const { id } = await context.params;
    const roomId = normalizeRoomId(id);
    const access = await getRoomAccess(roomId, session.user.id ?? "");
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    const current = await getRoomDetails(roomId);

    const { url } = (await request.json().catch(() => ({}))) as { url?: string };
    if (!url) return NextResponse.json({ error: "No URL provided." }, { status: 400 });

    const newImages = (current.chatBackgroundImages ?? []).filter((u) => u !== url);
    const newActiveUrl = current.activeChatBackgroundUrl === url
      ? (newImages[newImages.length - 1] ?? null)
      : current.activeChatBackgroundUrl;

    const { room } = await updateRoomChatBackgroundImages(roomId, newImages, newActiveUrl);

    if (url.startsWith("https://storage.googleapis.com/")) {
      try {
        const bucket = getFirebaseStorage();
        const bucketName = url.replace("https://storage.googleapis.com/", "").split("/")[0];
        const filePath = url.replace("https://storage.googleapis.com/" + bucketName + "/", "");
        await bucket.file(filePath).delete();
      } catch { /* ignore */ }
    }

    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Delete failed." }, { status: 500 });
  }
}