import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Big_Shoulders_Stencil, Commissioner } from "next/font/google";
import site from "@/lib/site.json";
import "./globals.css";

// Big Shoulders for headlines and figures, its stencil cut for the name alone, Commissioner for
// everything you read. All three are OFL.
const display = Big_Shoulders({ subsets: ["latin"], weight: "900", variable: "--face-display" });
const stencil = Big_Shoulders_Stencil({ subsets: ["latin"], weight: "900", variable: "--face-stencil" });
const text = Commissioner({ subsets: ["latin"], variable: "--face-text" });

// Absolute URLs for the link-preview image: production, each Vercel preview, and locally.
const host =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${site.name} · ${site.thesis}`,
  description: site.thesis,
  openGraph: { title: site.name, description: site.thesis, type: "website" },
  twitter: { card: "summary_large_image", title: site.name, description: site.thesis },
};

export const viewport: Viewport = { themeColor: site.themeColor, colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${stencil.variable} ${text.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
