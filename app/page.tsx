import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthForm } from "@/components/auth-form";
import DonateSection from "@/components/DonateSection";

export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Party Time — Watch, Listen & Play Together | Private Entertainment Rooms",
  description:
    "Create private rooms to watch movies, listen to music, play games, and chat in real time with family and friends. Synchronized YouTube playback, live reactions, multiplayer games, voice & video calls — free for all ages.",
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
  openGraph: {
    title: "Party Time — Your Private Entertainment Universe",
    description:
      "Sync movies, music & games with the people who matter most. Real-time chat, emoji reactions, voice & video calls — all in private rooms. Free, no ads, all ages.",
    type: "website",
    siteName: "Party Time",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Party Time — Watch, Listen & Play Together",
    description:
      "Private entertainment rooms for families, friends & couples. Synchronized movies, music, multiplayer games, and live chat — for all ages.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Party Time",
  description:
    "Private entertainment rooms for synchronized movies, music, games, and chat. Perfect for families, friends, and couples of all ages.",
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

export default async function Home() {
  const session = await auth();
  if (session?.user) redirect("/rooms");

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-8 lg:px-10 lg:py-10">
        <DonateSection />
        <AuthForm />
      </div>
    </>
  );
}
