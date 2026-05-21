import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { uploadToCloudinary, deleteFromCloudinary } from "@/lib/cloudinary";
import { getRoomAccess, getRoomDetails, normalizeRoomId, updateRoomChatBackgroundImages } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SIZE = 10 * 1024 * 1024;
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
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ error: "Only JPEG, PNG, WebP, and GIF images are allowed." }, { status: 400 });
    }
    if (file.size > MAX_SIZE) return NextResponse.json({ error: "Image must be under 10MB." }, { status: 400 });

    const imageUrl = await uploadToCloudinary(file, `party-time/rooms/${roomId}/chat-backgrounds`);

    const newImages = [...(current.chatBackgroundImages ?? []), imageUrl];
    const { room, removedImages } = await updateRoomChatBackgroundImages(roomId, newImages, imageUrl);

    // Delete removed images from Cloudinary (best-effort)
    await Promise.all(removedImages.map((url) => deleteFromCloudinary(url)));

    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed." },
      { status: 500 }
    );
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
    const newActiveUrl =
      current.activeChatBackgroundUrl === url
        ? (newImages[newImages.length - 1] ?? null)
        : current.activeChatBackgroundUrl;

    const { room } = await updateRoomChatBackgroundImages(roomId, newImages, newActiveUrl);

    await deleteFromCloudinary(url);

    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Delete failed." },
      { status: 500 }
    );
  }
}
