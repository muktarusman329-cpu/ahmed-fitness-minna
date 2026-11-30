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
    description: `A look inside ${content.brand.name}: the training floor, equipment and spaces.`,
    path: "/gallery",
    ogImage: "/og/gallery.png",
  });
}

export default async function GalleryPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Gallery"
        intro="The floor, the equipment and the spaces you will use. Open any image for a closer look."
      />

      <Section>
        {content.gallery.length > 0 ? (
          <GalleryGrid items={content.gallery} />
        ) : (
          <EmptyState
            title="Photos are on the way"
            body="The gallery is being updated with real images of the gym. Contact us if you would like to visit first."
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
