import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Gallery",
    description: `Images published by ${content.brand.name}.`,
    path: "/gallery",
  });
}

export default async function GalleryPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Gallery"
        intro="Published images."
      />

      <Section>
        {content.gallery.length > 0 ? (
          <GalleryGrid items={content.gallery} />
        ) : (
          <EmptyState
            title="No images published"
            body="No gym images have been assigned to the gallery."
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
