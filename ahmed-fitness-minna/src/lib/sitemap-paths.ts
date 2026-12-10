import type { SiteContent } from "@/server/content";

/**
 * Builds public sitemap paths. Membership routes depend on published database
 * plans rather than the static config plan array.
 */
export function buildSitemapPaths(
  content: SiteContent,
  publishedPlanCount: number,
): string[] {
  const paths = new Set<string>(["/"]);

  if (content.programs.length > 0) paths.add("/programs");
  if (content.schedule.length > 0) paths.add("/schedule");
  if (content.trainers.length > 0) paths.add("/trainers");
  if (content.gallery.length > 0) paths.add("/gallery");
  if (content.about.paragraphs.length > 0) paths.add("/about");
  if (content.contact.phone || content.contact.email || content.contact.address) {
    paths.add("/contact");
  }
  if (content.legal.privacy) paths.add("/privacy");
  if (content.legal.terms) paths.add("/terms");

  if (publishedPlanCount > 0) {
    paths.add("/pricing");
    paths.add("/join");
  } else if (content.leadForm.enabled) {
    paths.add("/join");
  }

  content.programs.forEach((program) => paths.add(`/programs/${program.slug}`));
  content.trainers.forEach((trainer) => paths.add(`/trainers/${trainer.slug}`));

  return [...paths];
}
