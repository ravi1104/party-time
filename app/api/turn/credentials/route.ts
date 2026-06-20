import { NextResponse } from "next/server";
import { auth } from "@/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type IceServer = {
  urls: string | string[];
  username?: string;
  credential?: string;
};

export async function GET() {
  // 1. Ensure the user is authenticated before handing out credentials
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  // 2. Read your custom server credentials from the environment
  const turnUrls = process.env.TURN_URLS?.split(",").map((u) => u.trim()).filter(Boolean) ?? [];
  const turnUsername = process.env.TURN_USERNAME;
  const turnCredential = process.env.TURN_CREDENTIAL;

  if (!turnUrls.length || !turnUsername || !turnCredential) {
    return NextResponse.json(
      { error: "TURN credentials are not configured properly." },
      { status: 503 }
    );
  }

  // 3. Construct the ICE servers array
  const iceServers: IceServer[] = [
    { 
      // Always include STUN so peers can try direct connections first
      urls: "stun:161.118.176.235:3478" 
    },
    { 
      // Fallback to your TURN server if direct connection fails
      urls: turnUrls, 
      username: turnUsername, 
      credential: turnCredential 
    }
  ];

  return NextResponse.json(iceServers, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}