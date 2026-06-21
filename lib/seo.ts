import type { Metadata, Viewport } from "next";

export const DEFAULT_SEO = {
  title: "Party Time — Watch, Listen & Play Together",
  description:
    "Create private rooms to watch movies, listen to music, play games, and chat in real time with family and friends. Free, all ages.",
  keywords: [
    "watch together online",
    "listen to music together",
    "private room",
    "synchronized video",
    "family entertainment",
    "multiplayer games online",
    "party room",
    "movie night online",
    "watch party",
    "music sync",
    "private chat room",
    "all ages entertainment",
  ],
  url: process.env.NEXT_PUBLIC_SITE_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL,
  ogImage: "/opengraph-image",
};

export const DEFAULT_VIEWPORT: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#020617",
  viewportFit: "cover",
};

interface SEOMetadataOptions {
  title?: string;
  description?: string;
  keywords?: string[];
  ogImage?: string;
  type?: "website" | "article" | "app";
  locale?: string;
  twitterHandle?: string;
  canonical?: string;
}

/**
 * Generate comprehensive SEO metadata for any page
 */
export function generateMetadata(options: SEOMetadataOptions = {}): Metadata {
  const {
    title = DEFAULT_SEO.title,
    description = DEFAULT_SEO.description,
    keywords = DEFAULT_SEO.keywords,
    ogImage = DEFAULT_SEO.ogImage,
    type = "website",
    locale = "en_US",
    twitterHandle = "@partytime_app",
    canonical,
  } = options;

  const baseUrl = DEFAULT_SEO.url?.replace(/\/$/, "");
  const fullUrl = baseUrl && canonical ? `${baseUrl}${canonical}` : canonical;

  return {
    title: {
      template: "%s | Party Time",
      default: title,
    },
    description,
    keywords,
    metadataBase: baseUrl ? new URL(baseUrl) : undefined,
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      title,
      description,
      url: fullUrl,
      type,
      siteName: "Party Time",
      locale,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: "Party Time",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      creator: twitterHandle,
      images: [ogImage],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "Party Time",
    },
    icons: {
      icon: [
        { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: "/icon-192.png",
      shortcut: "/icon-192.png",
    },
    manifest: "/manifest.json",
  };
}

/**
 * Generate JSON-LD structured data for better SEO
 */
export interface JsonLdOptions {
  name?: string;
  description?: string;
  type?: "WebApplication" | "Organization" | "LocalBusiness";
  image?: string;
  url?: string;
  email?: string;
  phone?: string;
}

export function generateJsonLd(options: JsonLdOptions = {}) {
  const {
    name = "Party Time",
    description = DEFAULT_SEO.description,
    type = "WebApplication",
    image = DEFAULT_SEO.ogImage,
    url = DEFAULT_SEO.url,
    email,
    phone,
  } = options;

  const baseStructure = {
    "@context": "https://schema.org",
    "@type": type,
    name,
    description,
    image: DEFAULT_SEO.url ? `${DEFAULT_SEO.url.replace(/\/$/, "")}${image}` : image,
    url,
  };

  // Add contact information if provided
  if (email || phone) {
    Object.assign(baseStructure, {
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "Support",
        ...(email && { email }),
        ...(phone && { telephone: phone }),
      },
    });
  }

  // Add application-specific fields
  if (type === "WebApplication") {
    return {
      ...baseStructure,
      applicationCategory: "EntertainmentApplication",
      operatingSystem: "Any",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      featureList: [
        "Synchronized YouTube playback",
        "Shared music playlists",
        "Multiplayer drawing game",
        "Snake & Ladder board game",
        "Real-time chat with reactions",
        "GIF sharing",
        "Voice and video calls",
        "Private rooms",
        "Free for all ages",
      ],
    };
  }

  return baseStructure;
}

/**
 * Generate breadcrumb structured data
 */
export function generateBreadcrumb(items: Array<{ name: string; url: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: DEFAULT_SEO.url ? `${DEFAULT_SEO.url.replace(/\/$/, "")}${item.url}` : item.url,
    })),
  };
}

/**
 * Generate FAQ structured data
 */
export function generateFAQ(
  faqs: Array<{ question: string; answer: string }>
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}
