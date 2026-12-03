import type { MetadataRoute } from "next";
import { buildSitemapPaths } from "@/lib/sitemap-paths";
import { getContent } from "@/server/content";
import { getPublishedMembershipPlans } from "@/server/membership-service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [content, publishedPlans] = await Promise.all([
    getContent(),
    getPublishedMembershipPlans(),
  ]);
  const siteUrl = content.siteUrl;
  if (!siteUrl) return [];

  const lastModified = new Date();
  const paths = buildSitemapPaths(content, publishedPlans.length);

  return paths.map((path) => ({
    url: new URL(path, siteUrl).toString(),
    lastModified,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/join" || path === "/pricing" ? 0.9 : 0.7,
  }));
}
