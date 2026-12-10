import { describe, expect, it } from "vitest";
import type { SiteContent } from "@/server/content";
import { buildManifest, PWA_ICONS } from "./manifest";

function content(overrides: Record<string, unknown> = {}): SiteContent {
  return {
    brand: { name: "AHMED FITNESS", shortName: "AHMED", tagline: "Train hard", favicon: "/x.png" },
    seo: { title: "AHMED FITNESS", description: "Strength training in Minna." },
    theme: { tokens: { primary: "#101010", accent: "#E02020" } },
    ...overrides,
  } as unknown as SiteContent;
}

describe("buildManifest", () => {
  it("takes its identity from the CMS branding rather than a constant", () => {
    const manifest = buildManifest(content());

    expect(manifest).toMatchObject({
      name: "AHMED FITNESS",
      short_name: "AHMED",
      description: "Strength training in Minna.",
    });
  });

  it("follows the configured palette for the splash and chrome colours", () => {
    expect(buildManifest(content())).toMatchObject({
      background_color: "#101010",
      theme_color: "#101010",
    });
    expect(buildManifest(content({ theme: { tokens: { primary: "#FAFAFA" } } }))).toMatchObject({
      background_color: "#FAFAFA",
      theme_color: "#FAFAFA",
    });
  });

  it("installs from the app root with a scope that excludes nothing else", () => {
    expect(buildManifest(content())).toMatchObject({
      id: "/",
      start_url: "/",
      scope: "/",
      display: "standalone",
    });
  });

  it("declares every icon with the size the file actually has", () => {
    expect(PWA_ICONS.map((icon) => `${icon.sizes} ${icon.purpose}`).sort()).toEqual([
      "192x192 any",
      "192x192 maskable",
      "512x512 any",
      "512x512 maskable",
    ]);
    expect(PWA_ICONS.map((icon) => icon.src).sort()).toEqual([
      "/icons/icon-192.png",
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-512.png",
    ]);
    expect(buildManifest(content()).icons).toEqual(PWA_ICONS);
  });
});
