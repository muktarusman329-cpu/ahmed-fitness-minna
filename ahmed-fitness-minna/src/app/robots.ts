import type { MetadataRoute } from "next";
import { getContent } from "@/server/content";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const content = await getContent();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/dev/"],
      },
    ],
    sitemap: new URL("/sitemap.xml", content.siteUrl).toString(),
    host: content.siteUrl,
  };
}
