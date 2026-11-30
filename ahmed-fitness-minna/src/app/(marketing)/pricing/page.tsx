import { CheckIcon } from "@/components/ui/Icons";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { FaqList } from "@/components/ui/FaqList";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { formatNaira } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Pricing",
    description: `Membership plans and prices at ${content.brand.name}, in Nigerian naira. Compare what each plan includes and request a free trial.`,
    path: "/pricing",
    ogImage: "/og/pricing.png",
  });
}

export default async function PricingPage() {
  const content = await getContent();
  const allFeatures = [...new Set(content.plans.flatMap((plan) => plan.features))];

  return (
    <>
      <PageHeader
        title="Pricing"
        intro="Clear plans, no checkout on this site. Choose a plan, send a request and the gym will confirm the details with you."
      />

      <Section>
        {content.plans.length > 0 ? (
          <>
            <ul className="price-grid">
              {content.plans.map((plan) => (
                <li key={plan.slug}>
                  <article
                    className={`price-card${plan.highlighted ? " price-card--highlighted" : ""}`}
                  >
                    <div className="price-card__head">
                      <h2>{plan.name}</h2>
                      {plan.highlighted ? <Badge tone="primary">Most popular</Badge> : null}
                    </div>
                    <p className="price-card__price">
                      <strong>{formatNaira(plan.priceNaira)}</strong>
                      <span>{plan.billingPeriod}</span>
                    </p>
                    <ul className="price-card__features">
                      {plan.features.map((feature) => (
                        <li key={feature}>
                          <CheckIcon size={16} aria-hidden="true" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                    <ButtonLink
                      href={`/join?plan=${plan.slug}`}
                      variant={plan.highlighted ? "primary" : "secondary"}
                      className="btn--full"
                    >
                      Choose {plan.name}
                    </ButtonLink>
                  </article>
                </li>
              ))}
            </ul>
            <p className="section-footnote">
              Prices are shown in Nigerian naira. Sending a request does not take a payment.
            </p>
          </>
        ) : (
          <EmptyState
            title="Plans are being updated"
            body="Membership details are being confirmed. Contact the gym for current pricing, or send a free trial request."
            action={<ButtonLink href="/join">Book a free trial</ButtonLink>}
          />
        )}
      </Section>

      {content.plans.length > 1 && allFeatures.length > 0 ? (
        <Section tone="surface" labelledBy="compare-title">
          <SectionHeading
            id="compare-title"
            title="Compare every plan"
            intro="A feature-by-feature view of what each plan includes."
          />
          <div className="table-scroll" role="region" aria-label="Plan comparison" tabIndex={0}>
            <table className="compare-table">
              <caption className="sr-only">Membership plan comparison</caption>
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  {content.plans.map((plan) => (
                    <th key={plan.slug} scope="col">
                      <span className="compare-table__plan">{plan.name}</span>
                      <span className="compare-table__price">{formatNaira(plan.priceNaira)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allFeatures.map((feature) => (
                  <tr key={feature}>
                    <th scope="row">{feature}</th>
                    {content.plans.map((plan) => {
                      const included = plan.features.includes(feature);
                      return (
                        <td key={plan.slug}>
                          {included ? (
                            <>
                              <CheckIcon size={18} aria-hidden="true" />
                              <span className="sr-only">Included</span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true">—</span>
                              <span className="sr-only">Not included</span>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      {content.faqs.length > 0 ? (
        <Section labelledBy="pricing-faq-title">
          <SectionHeading
            id="pricing-faq-title"
            title="Before you choose"
            intro="The questions that come up most often about plans, trials and the timetable."
          />
          <FaqList faqs={content.faqs} />
        </Section>
      ) : null}

      <CtaBand content={content} />
    </>
  );
}
