import type { Metadata, Viewport } from "next";
import { DM_Sans, Space_Grotesk } from "next/font/google";
import { NavigationProgress } from "@/components/NavigationProgress";
import { SWRegister } from "./sw-register";
import "./globals.css";

const headingFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
});

const bodyFont = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL
    ? new URL(process.env.NEXT_PUBLIC_SITE_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL!)
    : undefined,
  title: {
    default: "Party Time — Watch, Listen & Play Together",
    template: "%s | Party Time",
  },
  description:
    "Private entertainment rooms for synchronized movies, music, games, and live chat. Perfect for families, friends, and couples of all ages.",
  robots: { index: true, follow: true },
  appleWebApp: {
    capable: true,
    title: "Party Time",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#020617",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className={`${headingFont.variable} ${bodyFont.variable} relative min-h-screen text-white bg-slate-950`}>
        <NavigationProgress />
        <SWRegister />
        {children}
      </body>
    </html>
  );
}
