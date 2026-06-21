import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthForm } from "@/components/auth-form";
import DonateSection from "@/components/DonateSection";
import { generateMetadata as generateSEOMetadata, generateJsonLd } from "@/lib/seo";

export const runtime = "nodejs";

export const metadata: Metadata = generateSEOMetadata({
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
  type: "website",
  canonical: "/",
});

const jsonLd = generateJsonLd({
  name: "Party Time",
  description:
    "Private entertainment rooms for synchronized movies, music, games, and chat. Perfect for families, friends, and couples of all ages.",
  type: "WebApplication",
});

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
