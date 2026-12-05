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
import { ProgramCard } from "@/components/programs/ProgramCard";
import { TrainerCard } from "@/components/trainers/TrainerCard";
import { Magnetic } from "@/components/motion/Magnetic";
import { Reveal } from "@/components/motion/Reveal";
import { SmartImage } from "@/components/media/SmartImage";
import { TiltCard } from "@/components/motion/TiltCard";
import { pageMetadata } from "@/lib/metadata";
import { buildGymJsonLd } from "@/lib/jsonld";
import { imageFrameStyle } from "@/lib/images";
import { getContent } from "@/server/content";
import { getPublishedMembershipPlans } from "@/server/membership-service";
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
  const [content, publishedPlans] = await Promise.all([
    getContent(),
    getPublishedMembershipPlans(),
  ]);
  const hasPrimaryAboutContent = Boolean(
    content.about.title ||
      content.about.intro ||
      content.about.paragraphs.length > 0 ||
      content.about.image,
  );
  const hasAboutContent = hasPrimaryAboutContent || Boolean(content.about.secondaryImage);

  return (
    <>
      <Hero content={content} hasPublishedPlans={publishedPlans.length > 0} />

      {hasAboutContent ? (
        <Section id="about" labelledBy={content.about.title ? "about-title" : undefined}>
          {hasPrimaryAboutContent ? (
            <div className="about-layout">
              {content.about.image ? (
                <div className="about-media" style={imageFrameStyle(content.about.image)}>
                  <SmartImage
                    src={content.about.image.src}
                    alt={content.about.image.alt}
                    fill
                    sizes="(max-width: 900px) 92vw, 540px"
                  />
                </div>
              ) : null}
              <div className="prose">
                <span className="eyebrow">About {content.brand.shortName}</span>
                {content.about.title ? <h2 id="about-title">{content.about.title}</h2> : null}
                {content.about.intro ? <p><strong>{content.about.intro}</strong></p> : null}
                {content.about.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                <ButtonLink href="/about" className="btn--primary">
                  Learn more
                  <ArrowRightIcon size={17} aria-hidden="true" />
                </ButtonLink>
              </div>
            </div>
          ) : null}
          {content.about.secondaryImage ? (
            <figure className="about-secondary" style={imageFrameStyle(content.about.secondaryImage)}>
              <SmartImage
                src={content.about.secondaryImage.src}
                alt={content.about.secondaryImage.alt}
                fill
                sizes="(max-width: 1180px) 92vw, 1000px"
              />
            </figure>
          ) : null}
        </Section>
      ) : null}

      {content.features.length > 0 ? (
        <Section id="why" tone="surface" labelledBy="why-title">
          <SectionHeading
            id="why-title"
            title="Why train here"
            intro=""
          />
          <FeatureGrid features={content.features} />
        </Section>
      ) : null}

      {content.programs.length > 0 ? (
        <Section id="programs" labelledBy="programs-title">
          <SectionHeading
            id="programs-title"
            title="Programs built around progress"
            intro=""
            action={
              <ButtonLink href="/programs" className="btn--ghost">
                All programs
                <ArrowRightIcon size={17} aria-hidden="true" />
              </ButtonLink>
            }
          />
          <ul className="program-grid">
            {content.programs.slice(0, 3).map((program, index) => (
              <Reveal as="li" key={program.slug} delay={Math.min(index * 60, 180)}>
                <ProgramCard program={program} />
              </Reveal>
            ))}
          </ul>
        </Section>
      ) : null}

      {publishedPlans.length > 0 ? (
        <Section id="plans" tone="surface" labelledBy="plans-title">
          <SectionHeading
            id="plans-title"
            title="Membership plans"
            intro=""
            action={
              <ButtonLink href="/pricing" className="btn--ghost">
                Compare plans
                <ArrowRightIcon size={17} aria-hidden="true" />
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
                          <CheckIcon size={16} aria-hidden="true" />
                          {benefit}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="plan-card__footer">
                    <Magnetic className="magnetic--block">
                      <ButtonLink
                        href="/pricing"
                        className="btn--full"
                        variant="primary"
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
              <ButtonLink href="/schedule" className="btn--ghost">
                Full timetable
                <ArrowRightIcon size={17} aria-hidden="true" />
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
              <ButtonLink href="/trainers" className="btn--ghost">
                Meet the coaches
                <ArrowRightIcon size={17} aria-hidden="true" />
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
              <ButtonLink href="/gallery" className="btn--ghost">
                Full gallery
                <ArrowRightIcon size={17} aria-hidden="true" />
              </ButtonLink>
            }
          />
          <GalleryPreview gallery={content.gallery} />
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
              Have another question? <Link href="/contact">Contact AHMED FITNESS</Link>.
            </p>
          ) : null}
        </Section>
      ) : null}

      <CtaBand content={content} />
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
