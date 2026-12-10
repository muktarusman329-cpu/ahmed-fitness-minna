import { describe, expect, it } from "vitest";
import type { SiteContent } from "@/server/content";
import { buildSitemapPaths } from "./sitemap-paths";

function content(overrides: Record<string, unknown> = {}): SiteContent {
  return {
    programs: [],
    schedule: [],
    trainers: [],
    gallery: [],
    about: { paragraphs: [] },
    contact: { phone: "", email: "", address: "" },
    legal: { privacy: null, terms: null },
    leadForm: { enabled: false },
    ...overrides,
  } as unknown as SiteContent;
}

describe("buildSitemapPaths", () => {
  it("always includes the home page", () => {
    expect(buildSitemapPaths(content(), 0)).toEqual(["/"]);
  });

  it("adds catalog pages only when content exists", () => {
    const paths = buildSitemapPaths(
      content({
        programs: [{ slug: "strength" }],
        schedule: [{ id: "slot-1" }],
        trainers: [{ slug: "coach-ada" }],
        gallery: [{ id: "image-1" }],
        about: { paragraphs: ["Our story"] },
        contact: { phone: "+2348012345678", email: "", address: "" },
      }),
      0,
    );

    expect(paths).toEqual(
      expect.arrayContaining([
        "/",
        "/programs",
        "/schedule",
        "/trainers",
        "/gallery",
        "/about",
        "/contact",
        "/programs/strength",
        "/trainers/coach-ada",
      ]),
    );
  });

  it("adds legal pages only when published", () => {
    const paths = buildSitemapPaths(
      content({ legal: { privacy: { title: "Privacy" }, terms: null } }),
      0,
    );

    expect(paths).toContain("/privacy");
    expect(paths).not.toContain("/terms");
  });

  it("adds pricing and join when plans are published", () => {
    const paths = buildSitemapPaths(content(), 2);

    expect(paths).toContain("/pricing");
    expect(paths).toContain("/join");
  });

  it("adds join for an enabled enquiry form without published plans", () => {
    const paths = buildSitemapPaths(content({ leadForm: { enabled: true } }), 0);

    expect(paths).toContain("/join");
    expect(paths).not.toContain("/pricing");
  });
});
