import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { ProgramCard } from "@/components/programs/ProgramCard";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Programs",
    description: `Coached programs at ${content.brand.name}: strength, conditioning, mobility and more, with a level for every starting point.`,
    path: "/programs",
    ogImage: "/og/programs.png",
  });
}

export default async function ProgramsPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Programs"
        intro="Structured sessions with a coach, a level and a clear purpose. Start where you are and build from there."
      />

      <Section>
        {content.programs.length > 0 ? (
          <ul className="program-grid">
            {content.programs.map((program) => (
              <li key={program.slug}>
                <ProgramCard program={program} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Programs are being updated"
            body="The program list is being confirmed. Contact the gym and we will tell you what is running this week."
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
