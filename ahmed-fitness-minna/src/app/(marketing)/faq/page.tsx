import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FaqSearchable } from "@/components/ui/FaqList";
import { EmptyState } from "@/components/ui/EmptyState";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "FAQ",
    description: `Questions and answers published by ${content.brand.name}.`,
    path: "/faq",
  });
}

export default async function FAQPage() {
  const content = await getContent();

  return (
    <>
      <Section id="faq" className="page-header">
        <div className="page-header__inner">
          <h1>Questions, answered</h1>
          <p className="page-header__intro">
            Questions and answers published by {content.brand.name}.
          </p>
        </div>
      </Section>

      <Section id="faq-searchable" tone="surface" labelledBy="faq-search-title">
        <SectionHeading
          id="faq-search-title"
          title="Search our FAQ"
          intro="Type a question or browse by category below."
        />
        {content.faqs.length > 0 ? (
          <FaqSearchable
            faqs={content.faqs}
            title="Search our FAQ"
            description="Type a question or browse by category below."
          />
        ) : (
          <EmptyState
            title="No questions yet"
            body={`No frequently asked questions have been confirmed for ${content.brand.name} yet.`}
          />
        )}
        {content.contact.phone || content.contact.email ? (
          <p className="section-footnote" style={{ marginTop: "var(--space-24)", textAlign: "center" }}>
            Still have questions? <a href="/contact">Contact AHMED FITNESS</a>.
          </p>
        ) : null}
      </Section>
    </>
  );
}