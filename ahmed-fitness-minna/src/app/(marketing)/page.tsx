import { ArrowRightIcon } from "@/components/ui/Icons";
import Link from "next/link";
import { CtaBand } from "@/components/ui/CtaBand";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { FaqList } from "@/components/ui/FaqList";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FeatureGrid } from "@/components/home/FeatureGrid";
import { GalleryPreview } from "@/components/home/GalleryPreview";
import { Hero } from "@/components/home/Hero";
import { SchedulePreview } from "@/components/home/SchedulePreview";
import { Testimonials } from "@/components/home/Testimonials";
import { JsonLd } from "@/components/JsonLd";
import { ProgramAccordion } from "@/components/programs/ProgramCard";
import { TrainerCard } from "@/components/trainers/TrainerCard";
import { Magnetic } from "@/components/motion/Magnetic";
import { Reveal } from "@/components/motion/Reveal";
import { SmartImage } from "@/components/media/SmartImage";
import { TiltCard } from "@/components/motion/TiltCard";
import { pageMetadata } from "@/lib/metadata";
import { buildGymJsonLd } from "@/lib/jsonld";
import { imageFrameStyle } from "@/lib/images";
import { getContent } from "@/server/content";
import { getPageViewer } from "@/server/authz";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { joinHref, planPurchaseHref } from "@/lib/plans";
import { CheckIcon } from "@/components/ui/Icons";
import { formatNaira } from "@/lib/format";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: content.seo.title,
    description: content.seo.description,
    path: "/",
    absoluteTitle: true,
  });
}

export default async function HomePage() {
  const [content, publishedPlans, viewer] = await Promise.all([
    getContent(),
    getPublishedMembershipPlans(),
    getPageViewer().catch(() => null),
  ]);
  const hasPrimaryAboutContent = Boolean(
    content.about.title ||
      content.about.intro ||
      content.about.paragraphs.length > 0 ||
      content.about.image,
  );
  const aboutLead = content.about.intro || content.about.paragraphs[0] || "";
  const aboutTitle = content.about.title;
  const aboutTitleBrand = aboutTitle.match(/^About\s+(.+)$/i)?.[1] ?? "";

  return (
    <>
      <Hero content={content} ctaHref={joinHref(viewer)} />

      {hasPrimaryAboutContent || content.features.length > 0 ? (
        <Section
          id="about"
          tone="surface"
          className="about-band"
          labelledBy={aboutTitle ? "about-title" : undefined}
        >
          <div
            className={
              content.about.image ? "about-section about-section--media" : "about-section"
            }
          >
            <div className="about-section__intro">
              {aboutTitle ? (
                <h2 id="about-title">
                  {aboutTitleBrand ? (
                    <>
                      About <span className="about-section__brand">{aboutTitleBrand}</span>
                    </>
                  ) : (
                    aboutTitle
                  )}
                </h2>
              ) : null}
              {aboutLead ? <p className="about-section__text">{aboutLead}</p> : null}
            </div>
            <div className="about-section__features">
              {content.features.length > 0 ? (
                <FeatureGrid features={content.features} />
              ) : null}
            </div>
            {content.about.image ? (
              <div
                className="about-media about-section__media"
                style={imageFrameStyle(content.about.image)}
              >
                <SmartImage
                  src={content.about.image.src}
                  alt={content.about.image.alt}
                  fill
                  sizes="(max-width: 900px) 92vw, 40vw"
                />
              </div>
            ) : null}
            <ButtonLink href="/about" variant="primary" className="about-section__action">
              Learn more
              <ArrowRightIcon size="control" aria-hidden="true" />
            </ButtonLink>
          </div>
        </Section>
      ) : null}

      {content.programs.length > 0 ? (
        <Section id="programs" labelledBy="programs-title">
          <div className="split-section">
            <div className="split-section__lead">
              <div className="split-section__intro">
                <span className="eyebrow">Programs</span>
                <h2 id="programs-title">Programs built around progress</h2>
              </div>
              <ButtonLink href="/programs" variant="primary" className="split-section__link">
                All programs
                <ArrowRightIcon size="control" aria-hidden="true" />
              </ButtonLink>
            </div>
            <div className="split-section__features">
              <ProgramAccordion programs={content.programs.slice(0, 3)} />
            </div>
          </div>
        </Section>
      ) : null}

      {publishedPlans.length > 0 ? (
        <Section id="plans" tone="surface" labelledBy="plans-title">
          <SectionHeading
            id="plans-title"
            title="Membership plans"
            intro=""
            action={
              <ButtonLink href="/pricing" variant="ghost">
                Compare plans
                <ArrowRightIcon size="control" aria-hidden="true" />
              </ButtonLink>
            }
          />
          <ul className="price-grid">
            {publishedPlans.map((plan, index) => (
              <Reveal
                as="li"
                key={plan._id.toHexString()}
                delay={Math.min(index * 60, 180)}
              >
                <TiltCard as="article" maxTilt={2.5} className="price-card">
                  <div className="price-card__head">
                    <h2>{plan.name}</h2>
                  </div>
                  {plan.description ? <p>{plan.description}</p> : null}
                  <p className="price-card__price">
                    <strong>{formatNaira(plan.priceNaira)}</strong>
                    <span>{plan.duration} {plan.durationUnit}{plan.duration === 1 ? "" : "s"}</span>
                  </p>
                  {plan.benefits.length > 0 ? (
                    <ul className="price-card__features">
                      {plan.benefits.map((benefit, index) => (
                        <li key={`${plan._id.toHexString()}-${index}`}>
                          <CheckIcon size="caption" aria-hidden="true" />
                          {benefit}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="plan-card__footer">
                    <Magnetic className="magnetic--block">
                      <ButtonLink
                        href={planPurchaseHref(viewer, plan._id.toHexString())}
                        variant="primary"
                        fullWidth
                      >
                        Choose {plan.name}
                      </ButtonLink>
                    </Magnetic>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </ul>
        </Section>
      ) : null}

      {content.schedule.length > 0 ? (
        <Section id="schedule" labelledBy="schedule-title">
          <SectionHeading
            id="schedule-title"
            title="Training schedule"
            intro=""
            action={
              <ButtonLink href="/schedule" variant="ghost">
                Full timetable
                <ArrowRightIcon size="control" aria-hidden="true" />
              </ButtonLink>
            }
          />
          <SchedulePreview
            schedule={content.schedule}
            programs={content.programs}
            trainers={content.trainers}
          />
        </Section>
      ) : null}

      {content.trainers.length > 0 ? (
        <Section id="trainers" tone="surface" labelledBy="trainers-title">
          <SectionHeading
            id="trainers-title"
            title="Coaches"
            intro=""
            action={
              <ButtonLink href="/trainers" variant="ghost">
                Meet the coaches
                <ArrowRightIcon size="control" aria-hidden="true" />
              </ButtonLink>
            }
          />
          <ul className="trainer-grid">
            {content.trainers.slice(0, 3).map((trainer, index) => (
              <Reveal as="li" key={trainer.slug} delay={Math.min(index * 60, 180)}>
                <TrainerCard trainer={trainer} />
              </Reveal>
            ))}
          </ul>
        </Section>
      ) : null}

      {content.testimonials.length > 0 ? (
        <Section id="testimonials" tone="surface" labelledBy="testimonials-title">
          <SectionHeading
            id="testimonials-title"
            title="Member testimonials"
          />
          <Testimonials testimonials={content.testimonials} />
        </Section>
      ) : null}

      {content.gallery.length > 0 ? (
        <Section id="gallery" labelledBy="gallery-title">
          <SectionHeading
            id="gallery-title"
            title="Inside the gym"
            intro=""
            action={
              <ButtonLink href="/gallery" variant="ghost">
                Full gallery
                <ArrowRightIcon size="control" aria-hidden="true" />
              </ButtonLink>
            }
          />
          <GalleryPreview
            gallery={content.gallery}
            eyebrow={content.brand.shortName}
          />
        </Section>
      ) : null}

      {content.faqs.length > 0 ? (
        <Section id="faq" tone="surface" labelledBy="faq-title">
          <SectionHeading
            id="faq-title"
            title="Questions, answered"
            intro=""
          />
          <FaqList faqs={content.faqs} />
          {content.contact.phone || content.contact.email ? (
            <p className="section-footnote">
              Have another question? <Link href="/contact">Contact LAMAR FITNESS</Link>.
            </p>
          ) : null}
        </Section>
      ) : null}

      <CtaBand />
      <JsonLd
        data={buildGymJsonLd(
          content,
          publishedPlans.map((plan) => ({
            name: plan.name,
            priceNaira: plan.priceNaira,
            benefits: plan.benefits,
          })),
        )}
      />
    </>
  );
}
