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
import { PlanPicker } from "@/components/home/PlanPicker";
import { SchedulePreview } from "@/components/home/SchedulePreview";
import { Testimonials } from "@/components/home/Testimonials";
import { JsonLd } from "@/components/JsonLd";
import { ProgramCard } from "@/components/programs/ProgramCard";
import { TrainerCard } from "@/components/trainers/TrainerCard";
import { platePalette } from "@/config/theme";
import { pageMetadata } from "@/lib/metadata";
import { buildGymJsonLd } from "@/lib/jsonld";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: content.seo.title,
    description: content.seo.description,
    path: "/",
    ogImage: "/og/home.png",
    absoluteTitle: true,
  });
}

export default async function HomePage() {
  const content = await getContent();

  return (
    <>
      <Hero content={content} />

      {content.features.length > 0 ? (
        <Section id="why" tone="surface" labelledBy="why-title">
          <SectionHeading
            id="why-title"
            title="Why train here"
            intro="The details that separate a gym you join from one you keep using."
          />
          <FeatureGrid features={content.features} />
        </Section>
      ) : null}

      {content.programs.length > 0 ? (
        <Section id="programs" labelledBy="programs-title">
          <SectionHeading
            id="programs-title"
            title="Programs built around progress"
            intro="Every session has a name, a level and a coach. Pick a starting point and we’ll help you settle in."
            action={
              <ButtonLink href="/programs" className="btn--ghost">
                All programs
                <ArrowRightIcon size={17} aria-hidden="true" />
              </ButtonLink>
            }
          />
          <ul className="program-grid">
            {content.programs.slice(0, 3).map((program) => (
              <li key={program.slug}>
                <ProgramCard program={program} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {content.plans.length > 0 ? (
        <Section id="plans" tone="surface" labelledBy="plans-title">
          <SectionHeading
            id="plans-title"
            title="Membership plans"
            intro="Choose a plan to preview it. Every plan includes gym access and a coached start."
            action={
              <ButtonLink href="/pricing" className="btn--ghost">
                Compare plans
                <ArrowRightIcon size={17} aria-hidden="true" />
              </ButtonLink>
            }
          />
          <PlanPicker plans={content.plans} colors={platePalette(content.theme)} />
        </Section>
      ) : null}

      {content.schedule.length > 0 ? (
        <Section id="schedule" labelledBy="schedule-title">
          <SectionHeading
            id="schedule-title"
            title="Training schedule"
            intro="A full week of coached sessions, built around work, school and family."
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
            intro="Small teams, clear instruction and someone watching your form when it matters."
            action={
              <ButtonLink href="/trainers" className="btn--ghost">
                Meet the coaches
                <ArrowRightIcon size={17} aria-hidden="true" />
              </ButtonLink>
            }
          />
          <ul className="trainer-grid">
            {content.trainers.slice(0, 3).map((trainer) => (
              <li key={trainer.slug}>
                <TrainerCard trainer={trainer} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {content.testimonials.length > 0 ? (
        <Section id="testimonials" tone="surface" labelledBy="testimonials-title">
          <SectionHeading
            id="testimonials-title"
            title="Member reviews"
            intro="First-hand experiences from people who train here."
            action={content.isDemo ? <span className="eyebrow">Sample reviews</span> : undefined}
          />
          <Testimonials testimonials={content.testimonials} isDemo={content.isDemo} />
        </Section>
      ) : null}

      {content.gallery.length > 0 ? (
        <Section id="gallery" labelledBy="gallery-title">
          <SectionHeading
            id="gallery-title"
            title="Inside the gym"
            intro="The floor, the equipment and the spaces you will actually use."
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
            intro="Still unsure about something? Call or message us and we will give you a straight answer."
          />
          <FaqList faqs={content.faqs} />
          <p className="section-footnote">
            Have another question? <Link href="/contact">Contact the gym</Link>.
          </p>
        </Section>
      ) : null}

      <CtaBand content={content} />
      <JsonLd data={buildGymJsonLd(content)} />
    </>
  );
}
