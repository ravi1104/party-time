import { NextResponse } from "next/server";
import { auth } from "@/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type IceServer = {
  urls?: string | string[];
  username?: string;
  credential?: string;
};

function isValidIceServer(value: unknown): value is IceServer {
  if (!value || typeof value !== "object") return false;
  const urls = (value as IceServer).urls;
  return typeof urls === "string" || (Array.isArray(urls) && urls.every((url) => typeof url === "string"));
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const apiKey = process.env.METERED_TURN_API_KEY;
  const apiOrigin = process.env.METERED_TURN_API_ORIGIN;

  // Prefer dynamic credentials from the Metered API.
  if (apiKey && apiOrigin) {
    try {
      const url = new URL("/api/v1/turn/credentials", apiOrigin);
      url.searchParams.set("apiKey", apiKey);

      const response = await fetch(url, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const data = (await response.json().catch(() => null)) as unknown;

      if (response.ok && Array.isArray(data)) {
        const iceServers = data.filter(isValidIceServer);
        if (iceServers.length) {
          return NextResponse.json(iceServers, {
            headers: { "Cache-Control": "no-store, max-age=0" },
          });
        }
      }
    } catch {
      // Fall through to static credentials.
    }
  }

  // Fall back to static server-side TURN credentials.
  const turnUrls = process.env.TURN_URLS?.split(",").map((u) => u.trim()).filter(Boolean) ?? [];
  const turnUsername = process.env.TURN_USERNAME;
  const turnCredential = process.env.TURN_CREDENTIAL;

  if (!turnUrls.length) {
    return NextResponse.json({ error: "TURN credentials are not configured." }, { status: 503 });
  }

  const iceServers: IceServer[] = [{ urls: turnUrls, username: turnUsername, credential: turnCredential }];

  return NextResponse.json(iceServers, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
