import type { Metadata } from "next";
import { DM_Sans, Space_Grotesk } from "next/font/google";
import { NavigationProgress } from "@/components/NavigationProgress";
import "./globals.css";

const headingFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
});

const bodyFont = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "party-time",
  description:
    "A minimal private movie room for two with secure login and synchronized room state.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${headingFont.variable} ${bodyFont.variable} bg-linear-to-br from-slate-950 via-zinc-950 to-indigo-950 text-white`}>
        <NavigationProgress />
        {children}
      </body>
    </html>
  );
}
