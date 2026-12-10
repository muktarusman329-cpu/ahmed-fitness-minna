import { describe, expect, it } from "vitest";
import { heroSlidesFor, MAX_HERO_SLIDES } from "@/lib/hero-slides";
import type { ImageAsset } from "@/config/schema";

function image(src: string): ImageAsset {
  return { src, alt: `${src} alt`, width: 1792, height: 1024 };
}

describe("heroSlidesFor", () => {
  it("keeps the poster first and appends configured slides", () => {
    const slides = heroSlidesFor(image("/one.webp"), [image("/two.webp"), image("/three.webp")]);
    expect(slides.map((slide) => slide.src)).toEqual([
      "/one.webp",
      "/two.webp",
      "/three.webp",
    ]);
  });

  it("drops duplicate and blank image references", () => {
    const slides = heroSlidesFor(image("/one.webp"), [
      image("/one.webp"),
      image("  "),
      image("/two.webp"),
    ]);
    expect(slides.map((slide) => slide.src)).toEqual(["/one.webp", "/two.webp"]);
  });

  it("works when only slides are configured and caps the rotation", () => {
    const slides = Array.from({ length: MAX_HERO_SLIDES + 3 }, (_, index) =>
      image(`/slide-${index}.webp`),
    );
    expect(heroSlidesFor(null, slides)).toHaveLength(MAX_HERO_SLIDES);
  });
});
