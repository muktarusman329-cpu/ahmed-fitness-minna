import { LeadForm } from "@/components/forms/LeadForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { PricingPicker } from "@/components/ui/PricingPicker";
import { Section } from "@/components/ui/Section";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { createTheme, platePalette } from "@/config/theme";
import type { Plan } from "@/config/schema";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";
import { getPublishedMembershipPlans } from "@/server/membership-service";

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
  const [content, publishedPlans] = await Promise.all([getContent(), getPublishedMembershipPlans()]);
  const params = await searchParams;
  const requested = Array.isArray(params.plan) ? params.plan[0] : params.plan;

  // Transform plans to include features from benefits for the picker
  const pickerPlans: Plan[] = publishedPlans.map((plan) => ({
    slug: plan._id.toHexString(),
    name: plan.name,
    priceNaira: plan.priceNaira,
    billingPeriod: `${plan.duration} ${plan.durationUnit}${plan.duration === 1 ? "" : "s"}`,
    features: plan.benefits,
    highlighted: false,
    plateCount: 2,
    plateTone: "primary",
  }));

  const theme = createTheme(content.colors);
  const colors = platePalette(theme);

  return (
    <>
      <PageHeader title="Join AHMED FITNESS" intro="Membership and enquiry information." />

      <Section>
        {pickerPlans.length > 0 ? (
          <PricingPicker
            plans={pickerPlans}
            colors={colors}
            title="Choose your membership"
            description="Compare membership options and find the right fit for your goals."
            ctaText="Get started with"
            onPlanSelect={(plan) => {
              // Could redirect to join with plan pre-selected
              // For now, the button in the picker handles navigation
            }}
          />
        ) : (
          <EmptyState
            title="Membership options not published"
            body="Pricing and plan details have not been configured."
          />
        )}
      </Section>

      {content.leadForm.enabled ? (
        <Section id="enquiry" className="join-layout">
          <div className="form-card">
            <h2>Send an enquiry</h2>
            <LeadForm
              plans={content.plans.map((plan) => ({ slug: plan.slug, name: plan.name }))}
              consent={content.leadForm.consent ?? ""}
              successTitle={content.leadForm.successTitle ?? ""}
              successBody={content.leadForm.successBody ?? ""}
              alreadyBody={content.leadForm.alreadyBody ?? ""}
              defaultInterest={requested ?? content.plans[0]?.slug ?? "general-enquiry"}
            />
          </div>
        </Section>
      ) : null}
    </>
  );
}
