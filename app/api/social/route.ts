import { NextResponse } from "next/server";
import {
  addReactionToPost,
  createSocialPost,
  getReadableSocialError,
  getSocialSnapshot,
} from "@/lib/social-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getSocialSnapshot();
    return NextResponse.json(snapshot);
  } catch (error) {
    return NextResponse.json({ error: getReadableSocialError(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const post = await createSocialPost(body);
    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: getReadableSocialError(error) }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { postId?: string };

    if (!body.postId) {
      throw new Error("Post id is required.");
    }

    const post = await addReactionToPost(body.postId);
    return NextResponse.json({ post });
  } catch (error) {
    return NextResponse.json({ error: getReadableSocialError(error) }, { status: 400 });
  }
}
