import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
// GRID/Heading: Saira Black Italic, saját szerverről (fontsource)
import "@fontsource/saira/800-italic.css";
import "@fontsource/saira/900-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Grid Project",
  description: "Grid Project task pool",
  icons: { icon: "/grid-icon.svg" },
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f181a" };


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hu" className={`dark ${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body className="font-sans text-sm">{children}</body>
    </html>
  );
}
