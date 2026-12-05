import { SmartImage } from "@/components/media/SmartImage";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { CtaBand } from "@/components/ui/CtaBand";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { dayNames } from "@/config/days";
import { formatClockTime } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { findTrainer, getContent } from "@/server/content";

type TrainerPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: TrainerPageProps) {
  const { slug } = await params;
  const content = await getContent();
  const trainer = findTrainer(content, slug);
  if (!trainer) return {};

  return pageMetadata({
    title: trainer.name,
    description: trainer.bio,
    path: `/trainers/${trainer.slug}`,
  });
}

export default async function TrainerPage({ params }: TrainerPageProps) {
  const { slug } = await params;
  const content = await getContent();
  const trainer = findTrainer(content, slug);
  if (!trainer) notFound();

  const slots = content.schedule
    .filter((slot) => slot.trainerSlug === trainer.slug)
    .sort((a, b) => {
      const dayDiff = dayNames.indexOf(a.day) - dayNames.indexOf(b.day);
      return dayDiff !== 0 ? dayDiff : a.startTime.localeCompare(b.startTime);
    });
  const programBySlug = new Map(content.programs.map((program) => [program.slug, program]));

  return (
    <>
      <PageHeader
        title={trainer.name}
        intro={trainer.role}
        above={
          <Link href="/trainers" className="back-link">
            <ArrowLeftIcon size={16} aria-hidden="true" />
            All trainers
          </Link>
        }
      />

      <Section>
        <div className="detail-layout">
          <div className="detail-media detail-media--portrait">
            <SmartImage
              src={trainer.photo.src}
              alt={trainer.photo.alt}
              width={trainer.photo.width}
              height={trainer.photo.height}
              sizes="(max-width: 900px) 92vw, 460px"
              priority
            />
          </div>
          <div className="detail-panel">
            <h2>About {trainer.name.split(" ")[0]}</h2>
            <p className="detail-bio">{trainer.bio}</p>
            <h3>Specialties</h3>
            {trainer.specialties.length > 0 ? (
              <ul className="tag-list">
                {trainer.specialties.map((specialty) => (
                  <li key={specialty}>{specialty}</li>
                ))}
              </ul>
            ) : (
              <p className="detail-bio">Specialties for this trainer will be listed soon.</p>
            )}
          </div>
        </div>

        {slots.length > 0 ? (
          <div className="detail-sessions">
            <h2>Sessions with {trainer.name.split(" ")[0]}</h2>
            <ul className="plain-sessions">
              {slots.map((slot) => {
                const program = programBySlug.get(slot.programSlug);
                return (
                  <li key={slot.id}>
                    <span className="plain-sessions__day">{slot.day}</span>
                    <time dateTime={slot.startTime}>{formatClockTime(slot.startTime)}</time>
                    <span className="plain-sessions__meta">
                      {program ? <Link href={`/programs/${program.slug}`}>{program.title}</Link> : null}
                      {slot.womenOnly ? " · Women-only" : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="section-footnote">
              See the <Link href="/schedule">full timetable</Link> for the whole week.
            </p>
          </div>
        ) : (
          <div className="detail-sessions">
            <h2>Sessions with {trainer.name.split(" ")[0]}</h2>
            <p className="detail-bio">
              No sessions are scheduled with this trainer this week. See the{" "}
              <Link href="/schedule">full timetable</Link> for the latest classes.
            </p>
          </div>
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
