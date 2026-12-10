import { PageHeader } from "@/components/ui/PageHeader";
import { BrandSheet } from "@/app/ui-gallery/brand-sheet";
import { GalleryShowcase } from "@/app/ui-gallery/showcase";
import { getContent } from "@/server/content";

export const metadata = {
  title: "Component gallery",
  robots: { index: false, follow: false },
};

export default async function UiGalleryPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Component gallery"
        intro="Development-only reference for the primitives in src/components/ui. Every state the app relies on should be visible here."
      />
      <BrandSheet brand={content.brand} />
      <GalleryShowcase />
    </>
  );
}
