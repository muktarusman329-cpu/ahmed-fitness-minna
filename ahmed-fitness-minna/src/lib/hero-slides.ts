import type { ImageAsset } from "@/config/schema";

export const MAX_HERO_SLIDES = 8;

export function heroSlidesFor(
  poster: ImageAsset | null,
  slides: ImageAsset[],
): ImageAsset[] {
  const seen = new Set<string>();
  return [...(poster ? [poster] : []), ...slides]
    .filter((slide) => {
      const src = slide.src.trim();
      if (!src || seen.has(src)) return false;
      seen.add(src);
      return true;
    })
    .slice(0, MAX_HERO_SLIDES);
}
