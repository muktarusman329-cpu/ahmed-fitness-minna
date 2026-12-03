import type { MetadataRoute } from "next";
import { getContent } from "@/server/content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const content = await getContent();
  const siteUrl = content.siteUrl;
  if (!siteUrl) return [];

  const lastModified = new Date();
  const paths = ["/"];

  if (content.programs.length > 0) paths.push("/programs");
  if (content.schedule.length > 0) paths.push("/schedule");
  if (content.plans.length > 0) paths.push("/pricing");
  if (content.trainers.length > 0) paths.push("/trainers");
  if (content.gallery.length > 0) paths.push("/gallery");
  if (content.about.paragraphs.length > 0) paths.push("/about");
  if (content.contact.phone || content.contact.email || content.contact.address) {
    paths.push("/contact");
  }
  if (content.leadForm.enabled) paths.push("/join");
  if (content.legal.privacy) paths.push("/privacy");
  if (content.legal.terms) paths.push("/terms");

  paths.push(
    ...content.programs.map((program) => `/programs/${program.slug}`),
    ...content.trainers.map((trainer) => `/trainers/${trainer.slug}`),
  );

  return paths.map((path) => ({
    url: new URL(path, siteUrl).toString(),
    lastModified,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/join" || path === "/pricing" ? 0.9 : 0.7,
  }));
}
