import type { Metadata, Viewport } from "next";
import { Open_Sans } from "next/font/google";
import en from "@/messages/en.json";
import "./globals.css";

// The proxy's nonce policy needs every page rendered per request (constitution II).
export const dynamic = "force-dynamic";

const openSans = Open_Sans({ subsets: ["latin"], variable: "--font-open-sans" });

export const metadata: Metadata = {
  title: { default: en.app.name, template: `%s · ${en.app.name}` },
  description: en.app.description,
  applicationName: en.app.name,
  icons: { icon: "/favicon.ico" },
  // A static file: the server holds no route of its own for it (constitution II).
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${openSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
