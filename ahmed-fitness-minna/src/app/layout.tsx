import type { Metadata, Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/geist/500.css";
import "@fontsource/geist/700.css";
import "./globals.css";
import "./midnight-neon.css";
import { Analytics } from "@/components/Analytics";
import { getContent } from "@/server/content";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#0F172A",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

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
    <html lang="en-NG" style={content.theme.cssVariables as CSSProperties}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
