import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL;

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/rooms", "/room/", "/rooma", "/donate"],
    },
    sitemap: baseUrl ? `${baseUrl.replace(/\/$/, "")}/sitemap.xml` : undefined,
  };
}
