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
  const image = new URL(ogImage ?? content.seo.ogImage.src, content.siteUrl).toString();
  const url = new URL(path, content.siteUrl).toString();

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    robots: noIndex ? { index: false, follow: false } : undefined,
    openGraph: {
      type: "website",
      url,
      siteName: content.brand.name,
      title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
