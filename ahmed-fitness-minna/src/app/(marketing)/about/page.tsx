import { SmartImage } from "@/components/media/SmartImage";
import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { imageFrameStyle } from "@/lib/images";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "About",
    description: content.about.intro || `About ${content.brand.name}.`,
    path: "/about",
  });
}

export default async function AboutPage() {
  const content = await getContent();
  const hasPrimaryAboutContent = Boolean(
    content.about.title ||
      content.about.intro ||
      content.about.paragraphs.length ||
      content.about.image,
  );
  const hasAboutContent = hasPrimaryAboutContent || Boolean(content.about.secondaryImage);

  return (
    <>
      <PageHeader
        title={content.about.title || "About AHMED FITNESS"}
        intro={content.about.intro || undefined}
      />
      <Section>
        {hasPrimaryAboutContent ? (
          <div className="about-layout">
            {content.about.image ? (
              <div className="about-media" style={imageFrameStyle(content.about.image)}>
                <SmartImage
                  src={content.about.image.src}
                  alt={content.about.image.alt}
                  fill
                  sizes="(max-width: 900px) 92vw, 540px"
                  priority
                />
              </div>
            ) : null}
            <div className="prose">
              {content.about.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </div>
        ) : hasAboutContent ? null : (
          <EmptyState
            title="About information not published"
            body="A description of AHMED FITNESS has not been configured."
          />
        )}
        {content.about.secondaryImage ? (
          <figure className="about-secondary" style={imageFrameStyle(content.about.secondaryImage)}>
            <SmartImage
              src={content.about.secondaryImage.src}
              alt={content.about.secondaryImage.alt}
              fill
              sizes="(max-width: 1180px) 92vw, 1120px"
            />
          </figure>
        ) : null}
      </Section>
      <CtaBand content={content} />
    </>
  );
}
