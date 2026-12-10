import { rawConfig } from "../../gym.config";
import { gymConfigSchema, type GalleryItem, type GymConfig, type Program } from "@/config/schema";
import { createTheme } from "@/config/theme";
import type { SiteContent } from "@/server/content";

/**
 * Public-page fixture: the shipped config defaults with the given sections
 * replaced. `getContent()` layers persisted CMS settings on top of the same
 * base, so a page test can pin either content state without a database.
 */
export function makeSiteContent(overrides: Partial<GymConfig> = {}): SiteContent {
  const config = gymConfigSchema.parse({ ...rawConfig, ...overrides });
  return {
    ...config,
    theme: createTheme(config.colors),
    siteUrl: "https://sample.example.test",
  };
}

export function makePlan(
  id: string,
  overrides: Partial<{ name: string; priceNaira: number; duration: number; durationUnit: string; benefits: string[] }> = {},
) {
  return {
    _id: { toHexString: () => id },
    name: "Sample Monthly",
    priceNaira: 25_000,
    duration: 1,
    durationUnit: "month",
    benefits: ["Unlimited gym access"],
    ...overrides,
  };
}

const image = {
  src: "/demo-assets/gallery/studio.png",
  alt: "Sample training floor",
  width: 1200,
  height: 800,
};

export function makeGalleryItem(id: string, overrides: Partial<GalleryItem> = {}): GalleryItem {
  return { id, label: "", image, ...overrides };
}

export function makeProgram(slug: string, overrides: Partial<Program> = {}): Program {
  return {
    slug,
    title: "Sample Strength Foundations",
    description: "A coached introduction to the three core lifts.",
    level: "Beginner",
    durationMinutes: 60,
    image,
    womenOnly: false,
    ...overrides,
  };
}
