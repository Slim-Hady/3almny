import type { Metadata } from "next";
import {
  JetBrains_Mono,
  Plus_Jakarta_Sans,
  Space_Grotesk,
} from "next/font/google";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { AlmyMascot } from "@/components/mascot/AlmyMascot";
import "katex/dist/katex.min.css";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3005"),
  title: {
    default: "3almny — Tactile Study Studio",
    template: "%s | 3almny",
  },
  description:
    "Turn dense university lecture slides into animated step-by-step visual lessons, Excalidraw active recall, and simple-English cheat sheets.",
  icons: {
    icon: [
      { url: "/images/3almny-icon.png", sizes: "512x512", type: "image/png" },
      {
        url: "/images/3almny-oauth-logo-120x120.png",
        sizes: "120x120",
        type: "image/png",
      },
    ],
    shortcut: "/images/3almny-icon.png",
    apple: [
      { url: "/images/3almny-icon.png", sizes: "512x512", type: "image/png" },
    ],
  },
  openGraph: {
    title: "3almny — Tactile Study Studio",
    description:
      "Turn dense university lecture slides into animated step-by-step visual lessons, Excalidraw active recall, and simple-English cheat sheets.",
    images: [
      {
        url: "/images/3almny-icon.png",
        width: 512,
        height: 512,
        alt: "3almny 8-bit study studio icon",
      },
    ],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FAF6EE] font-sans text-[#18181B] antialiased selection:bg-[#F4D37B] selection:text-[#18181B]">
        <AuthProvider>
          {children}
          <AlmyMascot />
        </AuthProvider>
      </body>
    </html>
  );
}
