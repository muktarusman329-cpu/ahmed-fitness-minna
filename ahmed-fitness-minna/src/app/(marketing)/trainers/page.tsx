import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { TrainerCard } from "@/components/trainers/TrainerCard";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Trainers",
    description: `Trainer information for ${content.brand.name}.`,
    path: "/trainers",
  });
}

export default async function TrainersPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Trainers"
        intro="Published trainer profiles."
      />

      <Section>
        {content.trainers.length > 0 ? (
          <ul className="trainer-grid">
            {content.trainers.map((trainer) => (
              <li key={trainer.slug}>
                <TrainerCard trainer={trainer} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Trainer profiles not published"
            body="Trainer profiles have not been configured."
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
