import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { ScheduleExplorer } from "@/components/schedule/ScheduleExplorer";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Schedule",
    description: `Schedule information for ${content.brand.name}.`,
    path: "/schedule",
  });
}

export default async function SchedulePage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Timetable"
        intro="Published schedule information."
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
            title="Schedule not published"
            body="Training times have not been configured."
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
