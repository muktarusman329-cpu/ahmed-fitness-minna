import Link from "next/link";
import { CheckIcon } from "@/components/ui/Icons";
import { CtaBand } from "@/components/ui/CtaBand";
import { LeadForm } from "@/components/forms/LeadForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { formatNaira } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

type JoinPageProps = {
  searchParams: Promise<{ plan?: string | string[] }>;
};

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Join",
    description: `Request a free trial or choose a plan at ${content.brand.name}. No payment is taken on this site.`,
    path: "/join",
    ogImage: "/og/join.png",
  });
}

export default async function JoinPage({ searchParams }: JoinPageProps) {
  const content = await getContent();
  const params = await searchParams;
  const requested = Array.isArray(params.plan) ? params.plan[0] : params.plan;
  const selectedPlan = content.plans.find((plan) => plan.slug === requested);
  const defaultInterest = selectedPlan?.slug ?? "free-trial";

  return (
    <>
      <PageHeader
        title="Book your first session."
        intro="Send a request and the gym will confirm a time with you. Nothing is charged on this site."
      />

      <Section>
        <div className="join-layout">
          <div className="form-card">
            <h2>Tell us about you</h2>
            <p>
              Choose the free trial if you are new, or pick a plan if you already know what you
              want. We will confirm the details before anything starts.
            </p>
            <LeadForm
              plans={content.plans.map((plan) => ({ slug: plan.slug, name: plan.name }))}
              freeTrialLabel={content.leadForm.freeTrialLabel}
              consent={content.leadForm.consent}
              successTitle={content.leadForm.successTitle}
              successBody={content.leadForm.successBody}
              alreadyBody={content.leadForm.alreadyBody}
              defaultInterest={defaultInterest}
            />
          </div>

          <aside className="join-aside" aria-labelledby="join-next-title">
            {content.plans.length > 0 ? (
              <div className="join-card">
                <h2>Plans at a glance</h2>
                <ul className="join-plan-list">
                  {content.plans.map((plan) => (
                    <li
                      key={plan.slug}
                      className={plan.slug === defaultInterest ? "is-selected" : undefined}
                    >
                      <div>
                        <span>{plan.name}</span>
                        <span>{plan.billingPeriod}</span>
                      </div>
                      <strong>{formatNaira(plan.priceNaira)}</strong>
                    </li>
                  ))}
                </ul>
                <Link href="/pricing" className="text-link">
                  Compare every plan
                </Link>
              </div>
            ) : null}

            <div className="join-card">
              <h2 id="join-next-title">What happens next</h2>
              <ol className="next-steps">
                <li>
                  <span>1</span>
                  <div>
                    <h3>We confirm your time</h3>
                    <p>The gym contacts you on the number you gave us.</p>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <h3>You train</h3>
                    <p>Arrive for your first session and meet the coach running it.</p>
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    <h3>You choose</h3>
                    <p>Join a plan only after you have seen the gym and asked your questions.</p>
                  </div>
                </li>
              </ol>
              <p className="join-note">
                <CheckIcon size={16} aria-hidden="true" />
                No payment is taken on this site.
              </p>
            </div>
          </aside>
        </div>
      </Section>

      <CtaBand content={content} />
    </>
  );
}
