import { LegalArticle } from "@/components/ui/LegalArticle";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: content.legal.privacy?.title ?? "Privacy",
    description: content.legal.privacy?.intro ?? `Privacy information for ${content.brand.name}.`,
    path: "/privacy",
  });
}

export default async function PrivacyPage() {
  const content = await getContent();
  const page = content.legal.privacy;

  return (
    <>
      <PageHeader title={page?.title ?? "Privacy"} intro={page?.intro} />
      <Section>
        {page ? (
          <LegalArticle page={page} />
        ) : (
          <EmptyState
            title="Privacy information not published"
            body="A privacy notice has not been configured."
          />
        )}
      </Section>
    </>
  );
}
