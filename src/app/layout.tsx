import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: "MailCast — Broadcast newsletters from your own Gmail",
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/icons/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
  manifest: "/icons/manifest.webmanifest",
  description:
    "The simplest way to send mass newsletter broadcasts straight from your Gmail account. Bring your app password, import your list, write, and send.",
  keywords: [
    "newsletter",
    "gmail broadcast",
    "mass email",
    "newsletter tool",
    "email marketing",
    "app password",
  ],
  authors: [{ name: "MailCast" }],
  openGraph: {
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "MailCast" }],
    title: "MailCast — Broadcast newsletters from your own Gmail",
    description:
      "Send mass newsletter broadcasts straight from your Gmail account. Simple, fast, affordable.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    images: ["/icons/icon-512.png"],
    title: "MailCast",
    description: "Broadcast newsletters from your own Gmail.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="antialiased bg-background text-foreground"
      >
        {children}
        <Toaster />
        <SonnerToaster position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
