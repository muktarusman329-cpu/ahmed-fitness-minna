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
    description: `Program information for ${content.brand.name}.`,
    path: "/programs",
  });
}

export default async function ProgramsPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Programs"
        intro="Published program information."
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
            title="Program information not published"
            body="Program details have not been configured."
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
