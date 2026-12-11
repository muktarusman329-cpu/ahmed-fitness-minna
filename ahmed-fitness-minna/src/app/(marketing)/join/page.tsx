import { headers } from "next/headers";
import { LeadForm } from "@/components/forms/LeadForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { PricingPicker } from "@/components/ui/PricingPicker";
import { Section } from "@/components/ui/Section";
import { pageMetadata } from "@/lib/metadata";
import { toEnquiryOptions } from "@/lib/plans";
import { toPricedPlans } from "@/lib/pricing";
import { getContent } from "@/server/content";
import { getAuthActor } from "@/server/authz";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { getPricingTierForActor } from "@/server/pricing";

type JoinPageProps = {
  searchParams: Promise<{ plan?: string | string[] }>;
};

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Join",
    description: `Membership and enquiry information for ${content.brand.name}.`,
    path: "/join",
  });
}

export default async function JoinPage({ searchParams }: JoinPageProps) {
  const [content, publishedPlans, actor] = await Promise.all([
    getContent(),
    getPublishedMembershipPlans(),
    getAuthActor(await headers()),
  ]);
  const params = await searchParams;
  const requested = Array.isArray(params.plan) ? params.plan[0] : params.plan;
  const planIds = new Set(publishedPlans.map((plan) => plan._id.toHexString()));
  const selectedPlanId = requested && planIds.has(requested) ? requested : undefined;

  // Same server-resolved tier the checkout will use, so this page cannot advertise a price the till
  // will not honour.
  const pricingTier = await getPricingTierForActor(actor);
  const pickerPlans = toPricedPlans(publishedPlans, pricingTier);
  const enquiryOptions = toEnquiryOptions(publishedPlans);
  const defaultInterest =
    selectedPlanId ?? enquiryOptions[0]?.slug ?? "general-enquiry";

  const planHrefs = Object.fromEntries(
    pickerPlans.map((plan) => [
      plan.slug,
      actor?.role === "Member"
        ? "/membership"
        : actor
          ? "/dashboard"
          : `/register?next=${encodeURIComponent("/membership")}&plan=${encodeURIComponent(plan.slug)}`,
    ]),
  );

  return (
    <>
      <PageHeader title={`Join ${content.brand.name}`} intro="Membership and enquiry information." />

      {pickerPlans.length > 0 ? (
        <PricingPicker
          plans={pickerPlans}
          tier={pricingTier}
          title={"Choose your commitment"}
          description="Every journey starts with a decision. Find the membership that matches your goals and start building a stronger you."
          ctaText="Get membership"
          planHrefs={planHrefs}
        />
      ) : (
        <Section>
          <EmptyState
            title="Membership options not published"
            body="Pricing and plan details have not been configured."
          />
        </Section>
      )}

      {content.leadForm.enabled ? (
        <Section id="enquiry" className="join-enquiry">
          <div className="form-card">
            <h2>Send an enquiry</h2>
            <LeadForm
              plans={enquiryOptions}
              consent={content.leadForm.consent ?? ""}
              successTitle={content.leadForm.successTitle ?? ""}
              successBody={content.leadForm.successBody ?? ""}
              alreadyBody={content.leadForm.alreadyBody ?? ""}
              defaultInterest={defaultInterest}
            />
          </div>
        </Section>
      ) : null}
    </>
  );
}
