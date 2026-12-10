"use client";

import { ButtonLink } from "@/components/ui/ButtonLink";
import type { Plan } from "@/config/schema";
import { formatNaira } from "@/lib/format";

type PricingPickerProps = {
  plans: Plan[];
  className?: string;
  title?: string;
  description?: string;
  ctaText?: string;
  onPlanSelect?: (plan: Plan) => void;
  planHrefs?: Record<string, string>;
};

function titleLines(title: string): string[] {
  return title
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function billingSuffix(period: string): string {
  const trimmed = period.trim();
  // The public cards read "/month"; other durations keep their configured value.
  return `/${trimmed.replace(/^1\s+/i, "")}`;
}

export function PricingPicker({
  plans,
  className = "",
  title = "Choose your plan",
  description = "Compare membership options and find the right fit for your goals.",
  ctaText = "Get membership",
  onPlanSelect,
  planHrefs,
}: PricingPickerProps) {
  if (plans.length === 0) return null;

  const lines = titleLines(title);
  const hasConfiguredFeature = plans.some((plan) => plan.highlighted);

  return (
    <section className={`pricing-plans ${className}`} aria-labelledby="pricing-plans-title">
      <div className="pricing-plans__inner">
        <header className="pricing-plans__header">
          <span className="pricing-plans__slashes" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <h2 id="pricing-plans-title" className="pricing-plans__title">
            {lines.map((line, index) => (
              <span className="pricing-plans__title-line" key={`${line}-${index}`}>
                {line}
                {index < lines.length - 1 ? " " : null}
              </span>
            ))}
          </h2>
          {description ? (
            <p className="pricing-plans__description">{description}</p>
          ) : null}
        </header>

        <ul className="pricing-plans__grid" data-count={Math.min(plans.length, 4)}>
          {plans.map((plan, index) => {
            // Published plans do not currently carry a featured flag, so the
            // first plan is the visual feature; an explicit flag still wins.
            const featured =
              plan.highlighted || (!hasConfiguredFeature && index === 0);
            const href = planHrefs?.[plan.slug] ?? `/join?plan=${encodeURIComponent(plan.slug)}`;

            return (
              <li
                key={plan.slug}
                className={`pricing-plans__card${featured ? " is-featured" : ""}`}
              >
                {featured ? (
                  <span className="pricing-plans__ribbon">Most popular</span>
                ) : null}
                <div className="pricing-plans__card-body">
                  <h3 className="pricing-plans__plan-name">{plan.name}</h3>
                  <p className="pricing-plans__price">
                    <strong className="pricing-plans__amount">
                      {formatNaira(plan.priceNaira)}
                    </strong>
                    <span className="pricing-plans__period">
                      {billingSuffix(plan.billingPeriod)}
                    </span>
                  </p>

                  {plan.features.length > 0 ? (
                    <ul
                      className="pricing-plans__features"
                      aria-label={`${plan.name} features`}
                    >
                      {plan.features.map((feature, featureIndex) => (
                        <li className="pricing-plans__feature" key={`${plan.slug}-${featureIndex}`}>
                          <span className="pricing-plans__marker" aria-hidden="true">
                            {"//"}
                          </span>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <ButtonLink
                    href={href}
                    variant="secondary"
                    className="pricing-plans__cta"
                    ariaLabel={`${ctaText} — ${plan.name}`}
                    onClick={() => onPlanSelect?.(plan)}
                  >
                    {ctaText}
                  </ButtonLink>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
