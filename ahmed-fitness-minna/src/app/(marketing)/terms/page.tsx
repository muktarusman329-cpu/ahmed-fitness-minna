import { LegalArticle } from "@/components/ui/LegalArticle";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: content.legal.terms?.title ?? "Terms",
    description: content.legal.terms?.intro ?? `Terms for ${content.brand.name}.`,
    path: "/terms",
  });
}

export default async function TermsPage() {
  const content = await getContent();
  const page = content.legal.terms;

  return (
    <>
      <PageHeader title={page?.title ?? "Terms"} intro={page?.intro} />
      <Section>
        {page ? (
          <LegalArticle page={page} />
        ) : (
          <EmptyState
            title="Terms not published"
            body="Terms of use have not been configured."
          />
        )}
      </Section>
    </>
  );
}
