import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandSheet } from "@/app/ui-gallery/brand-sheet";
import { ICON_REGISTRY, ICON_SIZES } from "@/components/ui/Icons";
import type { GymConfig } from "@/config/schema";

const WORDMARK: GymConfig["brand"] = {
  name: "LAMAR FITNESS",
  shortName: "LAMAR",
  tagline: "Train hard",
  logo: { src: "/cms/logo-wide.png", alt: "LAMAR FITNESS", width: 1900, height: 470 },
  logoOnLight: { src: "/cms/logo-wide-dark.png", alt: "LAMAR FITNESS", width: 1900, height: 470 },
  favicon: "/cms/square.png",
};

/** next/image rewrites every src into /_next/image?url=%2F…, so decode before comparing paths. */
function imageSources(html: string): string[] {
  return [...html.matchAll(/url=([^&"]+)/g)].map((match) => decodeURIComponent(match[1]));
}

const SQUARE: GymConfig["brand"] = {
  ...WORDMARK,
  logo: { src: "/cms/logo-square.png", alt: "LAMAR", width: 512, height: 512 },
};

/**
 * The brand sheet has to prove the thing DESIGN.md promises: the marks come from the configured
 * brand, not from a path baked into a component. If this file ever renders a `/content/` URL for a
 * configured gym, the CMS branding contract is broken somewhere in ui/Logo.
 */
describe("brand sheet", () => {
  it("renders the configured lockups and the configured favicon", () => {
    const sources = imageSources(renderToStaticMarkup(<BrandSheet brand={WORDMARK} />));
    expect(sources).toContain("/cms/logo-wide.png");
    expect(sources).toContain("/cms/logo-wide-dark.png");
    expect(sources).toContain("/cms/square.png");
  });

  it("keeps a wordmark out of the collapsed tile and uses a square logo when there is one", () => {
    expect(imageSources(renderToStaticMarkup(<BrandSheet brand={WORDMARK} />))).toContain(
      "/content/brand/lamar-mark.png",
    );
    expect(imageSources(renderToStaticMarkup(<BrandSheet brand={SQUARE} />))).toContain(
      "/cms/logo-square.png",
    );
  });

  it("shows the whole icon vocabulary, not a hand-picked subset", () => {
    const html = renderToStaticMarkup(<BrandSheet brand={WORDMARK} />);
    const names = Object.keys(ICON_REGISTRY);
    for (const name of names) {
      expect(html, name).toContain(`<code>${name}</code>`);
    }
    const grid = html.match(/class="brand-sheet__grid">([\s\S]*?)<\/ul>/)?.[1] ?? "";
    expect(grid.match(/<svg\b/g)?.length).toBe(names.length);
    expect(names.length).toBeGreaterThan(40);
  });

  it("lists every size step with its pixel value", () => {
    const html = renderToStaticMarkup(<BrandSheet brand={WORDMARK} />);
    for (const px of Object.values(ICON_SIZES)) {
      expect(html, String(px)).toContain(`${px}px`);
    }
  });

  it("demonstrates each typography role and the numeral treatment", () => {
    const html = renderToStaticMarkup(<BrandSheet brand={WORDMARK} />);
    for (const role of [
      "display",
      "page-title",
      "section-title",
      "subheading",
      "card-heading",
      "body",
      "supporting",
      "label",
      "metric",
      "index",
      "code",
    ]) {
      expect(html, role).toContain(`brand-type--${role}`);
    }
    expect(html).toContain("brand-sheet__figures");
  });

  it("never leaves a control named only by its glyph", () => {
    const html = renderToStaticMarkup(<BrandSheet brand={WORDMARK} />);
    const unnamed = [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)]
      .filter((match) => !match[1].replace(/<svg\b[\s\S]*?<\/svg>/g, "").trim())
      .filter((match) => !/aria-label="[^"]+"/.test(match[0]))
      .map((match) => match[0].slice(0, 80));
    expect(unnamed).toEqual([]);
  });
});
