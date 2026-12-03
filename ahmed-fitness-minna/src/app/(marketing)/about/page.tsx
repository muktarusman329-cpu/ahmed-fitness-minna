import Image from "next/image";
import type { CSSProperties } from "react";
import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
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
  const hasAboutContent = Boolean(
    content.about.title ||
      content.about.intro ||
      content.about.paragraphs.length ||
      content.about.image,
  );
  const primaryImageStyle: CSSProperties | undefined = content.about.image
    ? {
        width: `min(100%, ${content.about.image.width}px)`,
        aspectRatio: `${content.about.image.width} / ${content.about.image.height}`,
      }
    : undefined;
  const secondaryImageStyle: CSSProperties | undefined = content.about.secondaryImage
    ? {
        width: `min(100%, ${content.about.secondaryImage.width}px)`,
        aspectRatio: `${content.about.secondaryImage.width} / ${content.about.secondaryImage.height}`,
      }
    : undefined;

  return (
    <>
      <PageHeader
        title={content.about.title || "About AHMED FITNESS"}
        intro={content.about.intro || undefined}
      />
      <Section>
        {hasAboutContent ? (
          <div className="about-layout">
            {content.about.image ? (
              <div className="about-media" style={primaryImageStyle}>
                <Image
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
        ) : (
          <EmptyState
            title="About information not published"
            body="A description of AHMED FITNESS has not been configured."
          />
        )}
        {content.about.secondaryImage ? (
          <figure className="about-secondary" style={secondaryImageStyle}>
            <Image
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
