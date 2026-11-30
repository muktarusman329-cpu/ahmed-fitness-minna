import { LegalArticle } from "@/components/ui/LegalArticle";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: content.legal.privacy.title,
    description: content.legal.privacy.intro,
    path: "/privacy",
    ogImage: "/og/privacy.png",
  });
}

export default async function PrivacyPage() {
  const content = await getContent();
  const page = content.legal.privacy;

  return (
    <>
      <PageHeader title={page.title} intro={page.intro} />
      <Section>
        <LegalArticle page={page} />
      </Section>
    </>
  );
}
