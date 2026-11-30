import Image from "next/image";
import { ClockIcon, MapPinIcon } from "@/components/ui/Icons";
import { CtaBand } from "@/components/ui/CtaBand";
import { FeatureGrid } from "@/components/home/FeatureGrid";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { formatClockTime } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "About",
    description: content.about.intro,
    path: "/about",
    ogImage: "/og/about.png",
  });
}

export default async function AboutPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader title={content.about.title} intro={content.about.intro} />

      <Section>
        <div className="about-layout">
          <div className="about-media">
            <Image
              src={content.about.image.src}
              alt={content.about.image.alt}
              width={content.about.image.width}
              height={content.about.image.height}
              sizes="(max-width: 900px) 92vw, 540px"
              priority
            />
          </div>
          <div className="prose">
            {content.about.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>
        {content.about.secondaryImage ? (
          <figure className="about-secondary">
            <Image
              src={content.about.secondaryImage.src}
              alt={content.about.secondaryImage.alt}
              width={content.about.secondaryImage.width}
              height={content.about.secondaryImage.height}
              sizes="(max-width: 1180px) 92vw, 1120px"
            />
          </figure>
        ) : null}
      </Section>

      {content.features.length > 0 ? (
        <Section tone="surface" labelledBy="about-features-title">
          <SectionHeading
            id="about-features-title"
            title="What you can expect"
            intro="The practical things that make training easier to keep up with."
          />
          <FeatureGrid features={content.features} />
        </Section>
      ) : null}

      <Section labelledBy="visit-title">
        <SectionHeading
          id="visit-title"
          title="Come and see the place"
          intro="Walk in during opening hours or send a request first and we will meet you at the door."
        />
        <div className="info-grid">
          <div className="info-card">
            <h3>
              <MapPinIcon size={18} aria-hidden="true" />
              Where we are
            </h3>
            <p>{content.contact.address}</p>
            {content.contact.mapsUrl ? (
              <a
                className="text-link"
                href={content.contact.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open in Google Maps
              </a>
            ) : null}
          </div>
          <div className="info-card">
            <h3>
              <ClockIcon size={18} aria-hidden="true" />
              Opening hours
            </h3>
            {content.hours.length > 0 ? (
              <dl className="hours-list">
                {content.hours.map((entry) => (
                  <div key={entry.day}>
                    <dt>{entry.day}</dt>
                    <dd>
                      {formatClockTime(entry.opens)} to {formatClockTime(entry.closes)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p>Contact us for current opening hours.</p>
            )}
          </div>
        </div>
      </Section>

      <CtaBand content={content} />
    </>
  );
}
