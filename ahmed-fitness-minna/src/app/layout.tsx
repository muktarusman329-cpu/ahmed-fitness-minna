import type { Metadata, Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import { fontVariables } from "./fonts";
import "./globals.css";
import "./marketing-extras.css";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { getContent } from "@/server/content";

export const dynamic = "force-dynamic";

// The browser chrome picks up the configured palette, so a gym that changes its primary colour
// does not keep a near-black bar above a different site.
export async function generateViewport(): Promise<Viewport> {
  const content = await getContent();
  return {
    themeColor: content.theme.tokens.primary,
    colorScheme: "dark",
    width: "device-width",
    initialScale: 1,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const content = await getContent();
  return {
    metadataBase: content.siteUrl ? new URL(content.siteUrl) : undefined,
    title: {
      default: content.seo.title,
      template: `%s — ${content.brand.shortName}`,
    },
    description: content.seo.description,
    applicationName: content.brand.name,
    icons: {
      icon: content.brand.favicon,
      shortcut: content.brand.favicon,
      apple: content.brand.favicon,
    },
    formatDetection: { telephone: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const content = await getContent();

  return (
    <html lang="en-NG" className={fontVariables} style={content.theme.cssVariables as CSSProperties}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
