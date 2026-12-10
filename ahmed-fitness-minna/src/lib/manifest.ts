import type { MetadataRoute } from "next";
import type { SiteContent } from "@/server/content";

type ManifestIcon = NonNullable<MetadataRoute.Manifest["icons"]>[number];

/**
 * The installed-app icon set. These are the committed mark rather than the CMS upload because a
 * manifest has to state exact pixel dimensions, and only the bundled artwork has a size that is
 * known here. `public/content/logo.png` is a 512px square whose mark occupies the central 61%,
 * so it also satisfies the maskable safe zone without any padding work; the two files below are
 * uniform resamples of it, not a redrawn logo. Each size is listed twice because a manifest can
 * only declare one purpose per entry, and this artwork is honest for both.
 */
export const PWA_ICONS: ManifestIcon[] = [192, 512].flatMap((size) =>
  (["any", "maskable"] as const).map((purpose) => ({
    src: `/icons/icon-${size}.png`,
    sizes: `${size}x${size}`,
    type: "image/png",
    purpose,
  })),
);

export function buildManifest(content: SiteContent): MetadataRoute.Manifest {
  return {
    name: content.brand.name,
    short_name: content.brand.shortName,
    description: content.seo.description,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: content.theme.tokens.primary,
    theme_color: content.theme.tokens.primary,
    icons: PWA_ICONS,
  };
}
