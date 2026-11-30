import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { ScheduleExplorer } from "@/components/schedule/ScheduleExplorer";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Schedule",
    description: `The weekly class timetable at ${content.brand.name}. Filter by class type, check levels and find women-only sessions.`,
    path: "/schedule",
    ogImage: "/og/schedule.png",
  });
}

export default async function SchedulePage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Timetable"
        intro="The full week of coached sessions. Filter by class type, then pick a day that fits around everything else."
      />

      <Section>
        {content.schedule.length > 0 ? (
          <ScheduleExplorer
            schedule={content.schedule}
            programs={content.programs}
            trainers={content.trainers}
          />
        ) : (
          <EmptyState
            title="The timetable is being finalised"
            body="Class times are being confirmed. Contact the gym for the current week, or send a request and we will let you know what is running."
            action={<ButtonLink href="/join">Book a free trial</ButtonLink>}
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
