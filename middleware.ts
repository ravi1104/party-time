import { NextResponse } from "next/server";
import { SECURITY_HEADERS } from "@/lib/security";

// Middleware always runs in the Edge runtime. Keep it free of database and
// auth-provider imports; protected server pages and API handlers verify the
// session themselves.
export function middleware() {
  const response = NextResponse.next();

  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }

  return response;
}

export const config = {
  matcher: ["/rooms/:path*", "/room/:path*", "/rooma", "/donate/:path*"],
};
