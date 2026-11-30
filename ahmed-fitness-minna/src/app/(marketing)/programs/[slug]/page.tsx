import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ClockIcon } from "@/components/ui/Icons";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { CtaBand } from "@/components/ui/CtaBand";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { dayNames } from "@/config/days";
import { formatClockTime, formatDuration } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { findProgram, getContent } from "@/server/content";

type ProgramPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  const content = await getContent();
  return content.programs.map((program) => ({ slug: program.slug }));
}

export async function generateMetadata({ params }: ProgramPageProps) {
  const { slug } = await params;
  const content = await getContent();
  const program = findProgram(content, slug);
  if (!program) return {};

  return pageMetadata({
    title: program.title,
    description: program.description,
    path: `/programs/${program.slug}`,
    ogImage: `/og/program-${program.slug}.png`,
  });
}

export default async function ProgramPage({ params }: ProgramPageProps) {
  const { slug } = await params;
  const content = await getContent();
  const program = findProgram(content, slug);
  if (!program) notFound();

  const slots = content.schedule
    .filter((slot) => slot.programSlug === program.slug)
    .sort((a, b) => {
      const dayDiff = dayNames.indexOf(a.day) - dayNames.indexOf(b.day);
      return dayDiff !== 0 ? dayDiff : a.startTime.localeCompare(b.startTime);
    });
  const trainerBySlug = new Map(content.trainers.map((trainer) => [trainer.slug, trainer]));

  return (
    <>
      <PageHeader
        title={program.title}
        intro={program.description}
        above={
          <Link href="/programs" className="back-link">
            <ArrowLeftIcon size={16} aria-hidden="true" />
            All programs
          </Link>
        }
      >
        <div className="badge-row">
          <Badge>{program.level}</Badge>
          {program.womenOnly ? <Badge tone="accent">Women-only</Badge> : null}
          <Badge>
            <ClockIcon size={13} aria-hidden="true" />
            {formatDuration(program.durationMinutes)}
          </Badge>
        </div>
      </PageHeader>

      <Section>
        <div className="detail-layout">
          <div className="detail-media">
            <Image
              src={program.image.src}
              alt={program.image.alt}
              width={program.image.width}
              height={program.image.height}
              sizes="(max-width: 900px) 92vw, 560px"
              priority
            />
          </div>
          <div className="detail-panel">
            <h2>At a glance</h2>
            <dl className="fact-list">
              <div>
                <dt>Level</dt>
                <dd>{program.level}</dd>
              </div>
              <div>
                <dt>Session length</dt>
                <dd>{formatDuration(program.durationMinutes)}</dd>
              </div>
              <div>
                <dt>Session type</dt>
                <dd>{program.womenOnly ? "Women-only" : "Open to all members"}</dd>
              </div>
              <div>
                <dt>Sessions this week</dt>
                <dd>{slots.length}</dd>
              </div>
            </dl>
            <ButtonLink href="/join">Book a free trial</ButtonLink>
          </div>
        </div>

        {slots.length > 0 ? (
          <div className="detail-sessions">
            <h2>Weekly sessions</h2>
            <ul className="plain-sessions">
              {slots.map((slot) => {
                const trainer = trainerBySlug.get(slot.trainerSlug);
                return (
                  <li key={slot.id}>
                    <span className="plain-sessions__day">{slot.day}</span>
                    <time dateTime={slot.startTime}>{formatClockTime(slot.startTime)}</time>
                    <span className="plain-sessions__meta">
                      {trainer ? (
                        <Link href={`/trainers/${trainer.slug}`}>{trainer.name}</Link>
                      ) : (
                        "Coach to be confirmed"
                      )}
                      {slot.womenOnly || program.womenOnly ? " · Women-only" : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="section-footnote">
              Check the <Link href="/schedule">full timetable</Link> for filters and notes.
            </p>
          </div>
        ) : null}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
