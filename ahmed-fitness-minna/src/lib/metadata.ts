import type { Metadata } from "next";
import { getContent } from "@/server/content";

type PageMetadataOptions = {
  title: string;
  description: string;
  path: string;
  ogImage?: string;
  absoluteTitle?: boolean;
  noIndex?: boolean;
};

export async function pageMetadata({
  title,
  description,
  path,
  ogImage,
  absoluteTitle = false,
  noIndex = false,
}: PageMetadataOptions): Promise<Metadata> {
  const content = await getContent();
  const imagePath = ogImage ?? content.seo.ogImage?.src;
  const image = imagePath
    ? content.siteUrl
      ? new URL(imagePath, content.siteUrl).toString()
      : imagePath
    : undefined;
  const url = content.siteUrl ? new URL(path, content.siteUrl).toString() : undefined;

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: url ? { canonical: url } : undefined,
    robots: noIndex ? { index: false, follow: false } : undefined,
    openGraph: {
      type: "website",
      url,
      siteName: content.brand.name,
      title,
      description,
      images: image ? [{ url: image, width: 1200, height: 630, alt: title }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}
