import { beforeEach, describe, expect, it, vi } from "vitest";
import { getContent } from "@/server/content";
import { makeGalleryItem, makeSiteContent } from "@/test/site-content";
import { renderPage } from "@/test/render-page";
import GalleryPage from "./page";

vi.mock("@/server/content", async () => {
  const actual = await vi.importActual<typeof import("@/server/content")>("@/server/content");
  return { ...actual, getContent: vi.fn(), findProgram: vi.fn(), findTrainer: vi.fn() };
});
// The footer band aims its call to action at the visitor's sign-in state.
vi.mock("@/server/authz", async () => {
  const actual = await vi.importActual<typeof import("@/server/authz")>("@/server/authz");
  return { ...actual, getPageViewer: vi.fn(async () => null) };
});

describe("/gallery public images", () => {
  beforeEach(() => {
    vi.mocked(getContent).mockResolvedValue(makeSiteContent());
  });

  it("renders a viewer control for every published image", async () => {
    vi.mocked(getContent).mockResolvedValue(
      makeSiteContent({
        gallery: [
          makeGalleryItem("one", { image: { src: "/demo-assets/gallery/reception.png", alt: "Sample reception desk", width: 1200, height: 800 } }),
          makeGalleryItem("two", { image: { src: "/demo-assets/gallery/lockers.png", alt: "Sample locker room", width: 1200, height: 800 } }),
        ],
      }),
    );
    const html = await renderPage(await GalleryPage());

    expect(html).toContain('class="gallery-grid"');
    expect(html).toContain('aria-label="Open image: Sample reception desk"');
    expect(html).toContain('aria-label="Open image: Sample locker room"');
    expect((html.match(/Open image:/g) ?? []).length).toBe(2);
    expect(html).not.toContain("empty-state");
  });

  it("does not expose unassigned images and explains the empty gallery", async () => {
    vi.mocked(getContent).mockResolvedValue(makeSiteContent({ gallery: [] }));
    const html = await renderPage(await GalleryPage());

    expect(html).toContain("No images published");
    expect(html).toContain("No gym images have been assigned to the gallery.");
    expect(html).not.toContain("Open image:");
    expect(html).not.toContain('class="gallery-grid"');
  });
});
