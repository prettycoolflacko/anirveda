import type { Metadata, Viewport } from "next";
import {
  JetBrains_Mono,
  Pixelify_Sans,
  Press_Start_2P,
  Silkscreen,
} from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const press = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-press",
  display: "swap",
});

const silkscreen = Silkscreen({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-silk",
  display: "swap",
});

const pixelify = Pixelify_Sans({
  subsets: ["latin"],
  variable: "--font-pixelify",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jb",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KOSWEB — Kos & Cash Flow",
  description:
    "Self-hosted retro tracker for Kos Putra Fahrin, Kos Karmel, and personal cash flow.",
  applicationName: "KOSWEB",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KOSWEB",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#3b2a6b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${press.variable} ${silkscreen.variable} ${pixelify.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-dvh font-sans antialiased">
        {children}
        <Toaster
          position="top-center"
          duration={3000}
          toastOptions={{
            style: {
              background: "var(--ink)",
              color: "var(--paper)",
              border: "4px solid var(--pink)",
              borderRadius: "6px",
              boxShadow: "4px 4px 0 var(--plum)",
              fontFamily: "var(--font-label)",
            },
          }}
        />
      </body>
    </html>
  );
}
