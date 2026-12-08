import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import { publicEnv } from "@/lib/env";
import "./globals.css";

const fraunces = localFont({
  src: [
    { path: "./fonts/Fraunces-Variable.woff2", style: "normal", weight: "100 900" },
    { path: "./fonts/Fraunces-Italic-Variable.woff2", style: "italic", weight: "100 900" },
  ],
  variable: "--font-fraunces",
  display: "swap",
  fallback: ["Iowan Old Style", "Georgia", "serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: {
    default: "Secret Santa — The Magic of Giving",
    template: "%s · Secret Santa",
  },
  description:
    "Bring your favorite people together. Exchange surprises. Create memories that last forever. A cinematic, private Secret Santa for friends, family and teams.",
  openGraph: {
    title: "Secret Santa — The Magic of Giving",
    description: "Make Christmas a little more magical. Draw names, share wishlists and reveal your Secret Santa.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#060a18",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-gold-300 focus:px-4 focus:py-2 focus:text-midnight-950"
        >
          Skip to content
        </a>
        {children}
        <Toaster
          theme="dark"
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "!rounded-2xl !border !border-white/10 !bg-midnight-800/95 !text-snow !shadow-lift !backdrop-blur",
              description: "!text-mist",
              success: "[&_[data-icon]]:!text-gold-300",
              error: "[&_[data-icon]]:!text-crimson-400",
            },
          }}
        />
      </body>
    </html>
  );
}
