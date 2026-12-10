import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { FaqList } from "@/components/ui/FaqList";
import { PageHeader } from "@/components/ui/PageHeader";
import { PricingPicker } from "@/components/ui/PricingPicker";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { pageMetadata } from "@/lib/metadata";
import { toPickerPlans } from "@/lib/plans";
import { getContent } from "@/server/content";
import { getPublishedMembershipPlans } from "@/server/membership-service";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Pricing",
    description: `Membership information for ${content.brand.name}.`,
    path: "/pricing",
  });
}

export default async function PricingPage() {
  const [content, plans] = await Promise.all([getContent(), getPublishedMembershipPlans()]);

  // Published database plans are the only public plan source.
  const pickerPlans = toPickerPlans(plans);

  return (
    <>
      <PageHeader
        title="Pricing"
        intro="Published membership options."
      />

      {pickerPlans.length > 0 ? (
        <>
          <PricingPicker
            plans={pickerPlans}
            title={"Choose pricing plans\nthat suit your goals"}
            description="Compare membership options and find the right fit for your goals."
            ctaText="Get membership"
          />
          <div className="container pricing-page__note">
            <p className="section-footnote">
              Prices are shown in Nigerian naira. Membership purchases are available in the
              member workspace.
            </p>
          </div>
        </>
      ) : (
        <Section>
          <EmptyState
            title="Membership options not published"
            body="Pricing and plan details have not been configured."
          />
        </Section>
      )}

      {content.faqs.length > 0 ? (
        <Section labelledBy="pricing-faq-title">
          <SectionHeading
            id="pricing-faq-title"
            title="Questions and answers"
          />
          <FaqList faqs={content.faqs} />
        </Section>
      ) : null}

      <CtaBand />
    </>
  );
}
