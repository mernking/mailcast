import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: "MailCast — Broadcast newsletters from your own Gmail",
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
    title: "MailCast — Broadcast newsletters from your own Gmail",
    description:
      "Send mass newsletter broadcasts straight from your Gmail account. Simple, fast, affordable.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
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
