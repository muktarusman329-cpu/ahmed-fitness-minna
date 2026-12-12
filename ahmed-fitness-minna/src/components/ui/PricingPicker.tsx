"use client";

import { ButtonLink } from "@/components/ui/ButtonLink";
import { Reveal } from "@/components/motion/Reveal";
import { formatNaira } from "@/lib/format";
import {
  PRICING_DISCOUNT_BASIS_POINTS,
  formatDiscountPercent,
  type PricedPlan,
  type PricingTier,
} from "@/lib/pricing";

type PricingPickerProps = {
  plans: PricedPlan[];
  /**
   * The server-resolved account tier. Every price in the grid is already priced for it, so the
   * component renders numbers and never decides a discount.
   */
  tier?: PricingTier;
  className?: string;
  eyebrow?: string;
  title?: string;
  description?: string;
  ctaText?: string;
  onPlanSelect?: (plan: PricedPlan) => void;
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

/**
 * The anchor card of the lineup. A gym marks one plan featured in the CMS and that always wins;
 * otherwise the monthly plan is the one people compare the rest against, and a lineup without one
 * falls back to the first plan so the section still has a centre of gravity.
 */
function featuredIndex(plans: PricedPlan[]): number {
  const configured = plans.findIndex((plan) => plan.highlighted);
  if (configured >= 0) return configured;
  const monthly = plans.findIndex((plan) => plan.variant === "month");
  return monthly >= 0 ? monthly : 0;
}

function tierLedger(tier: PricingTier): { label: string; body: string; applied: boolean } {
  if (tier === "student") {
    return {
      label: "Student account",
      body: `Prices below already include your ${formatDiscountPercent(PRICING_DISCOUNT_BASIS_POINTS.student)} account discount.`,
      applied: true,
    };
  }
  if (tier === "new-member") {
    return {
      label: "New member account",
      body: `Prices below already include your ${formatDiscountPercent(PRICING_DISCOUNT_BASIS_POINTS["new-member"])} joining discount on your first membership.`,
      applied: true,
    };
  }
  return {
    label: "Standard rates",
    body: `Newly registered members are charged ${formatDiscountPercent(PRICING_DISCOUNT_BASIS_POINTS["new-member"])} less, or ${formatDiscountPercent(PRICING_DISCOUNT_BASIS_POINTS.student)} less for a student account. The saving is decided when the account is created and shows here afterwards.`,
    applied: false,
  };
}

export function PricingPicker({
  plans,
  tier = "standard",
  className = "",
  // The page this sits on already prints its own heading, so the band adds an eyebrow and a
  // marketing paragraph on top of it and the visitor reads four labels before the first price.
  eyebrow = "",
  title = "Choose your commitment",
  description = "",
  ctaText = "Get membership",
  onPlanSelect,
  planHrefs,
}: PricingPickerProps) {
  if (plans.length === 0) return null;

  const lines = titleLines(title);
  const anchor = featuredIndex(plans);
  const ledger = tierLedger(tier);

  return (
    <section className={`pricing-plans ${className}`} aria-labelledby="pricing-plans-title">
      <div className="pricing-plans__inner">
        <header className="pricing-plans__header">
          <span className="pricing-plans__slashes" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          {eyebrow ? <p className="pricing-plans__eyebrow">{eyebrow}</p> : null}
          <h2 id="pricing-plans-title" className="pricing-plans__title">
            {lines.map((line, index) => (
              <span className="pricing-plans__title-line" key={`${line}-${index}`}>
                {line}
                {index < lines.length - 1 ? " " : null}
              </span>
            ))}
          </h2>
          {description ? <p className="pricing-plans__description">{description}</p> : null}
          <p className="pricing-plans__ledger" data-applied={ledger.applied ? "true" : "false"}>
            <span className="pricing-plans__ledger-label">{ledger.label}</span>
            <span className="pricing-plans__ledger-body">{ledger.body}</span>
          </p>
        </header>

        <ul className="pricing-plans__grid" data-count={Math.min(plans.length, 5)}>
          {plans.map((plan, index) => {
            const featured = index === anchor;
            const discounted = plan.discountPercent > 0;
            const href = planHrefs?.[plan.slug] ?? `/join?plan=${encodeURIComponent(plan.slug)}`;
            const period = plan.billingPeriod.trim();

            return (
              <Reveal
                as="li"
                key={plan.slug}
                className="pricing-plans__item"
                delay={Math.min(index * 70, 280)}
              >
                <article
                  className={`pricing-plans__card${featured ? " is-featured" : ""}`}
                  data-variant={plan.variant}
                >
                  {/* The plan name is the heading, and the amount, period and saving each carry their
                      own long-form text, so a label here would only repeat what is already read. */}
                  {featured ? (
                    <span className="pricing-plans__ribbon">Most popular</span>
                  ) : null}
                  <div className="pricing-plans__card-body">
                    <p className="pricing-plans__index" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </p>
                    <h3 className="pricing-plans__plan-name">{plan.name}</h3>
                    <p className="pricing-plans__duration">
                      {period} of membership
                    </p>

                    <div className="pricing-plans__pricing">
                      {discounted ? (
                        <p className="pricing-plans__was">
                          <span className="sr-only">List price </span>
                          <s>{formatNaira(plan.basePriceNaira)}</s>
                        </p>
                      ) : null}
                      <p className="pricing-plans__price">
                        <strong className="pricing-plans__amount">
                          {formatNaira(plan.priceNaira)}
                        </strong>
                        <span className="pricing-plans__period" aria-hidden="true">
                          {billingSuffix(period)}
                        </span>
                        <span className="sr-only"> for {period}</span>
                      </p>
                      {discounted ? (
                        <p className="pricing-plans__saving">
                          <span className="pricing-plans__saving-mark">
                            {`−${plan.discountPercent}%`}
                          </span>
                          <span className="pricing-plans__saving-label">
                            {plan.discountLabel}
                          </span>
                          {plan.savedNaira > 0 ? (
                            <span className="pricing-plans__saved">
                              <span className="sr-only">You save </span>
                              {formatNaira(plan.savedNaira)}
                            </span>
                          ) : null}
                        </p>
                      ) : null}
                    </div>

                    {plan.description ? (
                      <p className="pricing-plans__blurb">{plan.description}</p>
                    ) : null}

                    {plan.features.length > 0 ? (
                      <ul className="pricing-plans__features" aria-label={`${plan.name} features`}>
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
                      variant={featured ? "accent" : "secondary"}
                      className="pricing-plans__cta"
                      ariaLabel={`${ctaText} — ${plan.name}`}
                      onClick={() => onPlanSelect?.(plan)}
                    >
                      {ctaText}
                    </ButtonLink>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
