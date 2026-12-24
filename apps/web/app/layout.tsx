import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/standard.css";
import "@fontsource/source-serif-4/400-italic.css";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const title = "WorldMap AI: see every country at its true size";
const description = "Slide from the Mercator map to true sizes, drag countries over each other, and ask the map. Every number is calculated.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE ?? "http://localhost:3000"),
  title,
  description,
  icons: { icon: `${base}/icon.svg` },
  openGraph: { title, description, type: "website", images: [{ url: `${base}/preview.png`, width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#cfe6f1" },
    { media: "(prefers-color-scheme: dark)", color: "#10273a" },
  ],
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
