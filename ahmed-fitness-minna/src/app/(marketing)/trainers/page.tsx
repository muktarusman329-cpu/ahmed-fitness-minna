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
    description: `Meet the coaches at ${content.brand.name}. Clear instruction, small groups and programming that moves at your pace.`,
    path: "/trainers",
    ogImage: "/og/trainers.png",
  });
}

export default async function TrainersPage() {
  const content = await getContent();

  return (
    <>
      <PageHeader
        title="Trainers"
        intro="Coaches who teach the basics properly, watch your form and remember what you are working towards."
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
            title="Coach profiles are being updated"
            body="The coaching team is being confirmed. Contact the gym to ask who is running each session."
          />
        )}
      </Section>

      <CtaBand content={content} />
    </>
  );
}
