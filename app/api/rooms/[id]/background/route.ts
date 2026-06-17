import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { uploadToCloudinary, deleteFromCloudinary } from "@/lib/cloudinary";
import { getRoomAccess, getRoomDetails, normalizeRoomId, updateRoomBackgroundImages } from "@/lib/room-store";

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

    const oldImages = current.backgroundImages ?? [];
    const imageUrl = await uploadToCloudinary(file, `party-time/rooms/${roomId}/backgrounds`);

    // Only keep the new image — replace any previous backgrounds
    const { room } = await updateRoomBackgroundImages(roomId, [imageUrl], imageUrl);

    // Delete all previous background images from Cloudinary (best-effort)
    await Promise.all(oldImages.map((url) => deleteFromCloudinary(url)));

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

    const newImages = (current.backgroundImages ?? []).filter((u) => u !== url);
    const newActiveUrl =
      current.activeBackgroundUrl === url
        ? (newImages[newImages.length - 1] ?? null)
        : current.activeBackgroundUrl;

    const { room } = await updateRoomBackgroundImages(roomId, newImages, newActiveUrl);

    await deleteFromCloudinary(url);

    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Delete failed." },
      { status: 500 }
    );
  }
}
