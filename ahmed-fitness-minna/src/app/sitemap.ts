import type { MetadataRoute } from "next";
import { getContent } from "@/server/content";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const content = await getContent();
  const lastModified = new Date();
  const staticPaths = [
    "/",
    "/programs",
    "/schedule",
    "/pricing",
    "/trainers",
    "/gallery",
    "/about",
    "/contact",
    "/join",
    "/privacy",
    "/terms",
  ];
  const paths = [
    ...staticPaths,
    ...content.programs.map((program) => `/programs/${program.slug}`),
    ...content.trainers.map((trainer) => `/trainers/${trainer.slug}`),
  ];

  return paths.map((path) => ({
    url: new URL(path, content.siteUrl).toString(),
    lastModified,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/join" || path === "/pricing" ? 0.9 : 0.7,
  }));
}
