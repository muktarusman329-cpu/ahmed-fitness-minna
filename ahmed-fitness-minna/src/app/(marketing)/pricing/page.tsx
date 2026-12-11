import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { FaqList } from "@/components/ui/FaqList";
import { PageHeader } from "@/components/ui/PageHeader";
import { PricingPicker } from "@/components/ui/PricingPicker";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { pageMetadata } from "@/lib/metadata";
import { planPurchaseHref } from "@/lib/plans";
import { toPricedPlans } from "@/lib/pricing";
import { getContent } from "@/server/content";
import { getPageViewer } from "@/server/authz";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { getPricingTierForActor } from "@/server/pricing";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Pricing",
    description: `Membership information for ${content.brand.name}.`,
    path: "/pricing",
  });
}

export default async function PricingPage() {
  const [content, plans, actor] = await Promise.all([
    getContent(),
    getPublishedMembershipPlans(),
    getPageViewer(),
  ]);

  // Published database plans are the only public plan source. The tier comes from the same server
  // rules the checkout applies, so a logged-in member sees the price they will actually be charged.
  const pricingTier = await getPricingTierForActor(actor);
  const pickerPlans = toPricedPlans(plans, pricingTier);

  // Without this mapping every card falls back to the intermediate /join catalogue, which shows the
  // same grid again and makes the visitor click an identical button a second time to buy anything.
  const planHrefs = Object.fromEntries(
    pickerPlans.map((plan) => [plan.slug, planPurchaseHref(actor, plan.slug)]),
  );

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
            tier={pricingTier}
            eyebrow="Membership"
            title={"Choose your\ncommitment."}
            description="Every journey starts with a decision. Find the membership that matches your goals and start building a stronger you."
            ctaText="Get membership"
            planHrefs={planHrefs}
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
