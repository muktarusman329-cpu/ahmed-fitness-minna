"use client";

import { useState, useMemo, type ReactNode } from "react";
import { CheckIcon, ChevronRightIcon } from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Badge } from "@/components/ui/Badge";
import { Magnetic } from "@/components/motion/Magnetic";
import { TiltCard } from "@/components/motion/TiltCard";
import { PlansVisual } from "@/components/home/PlansVisual";
import type { Plan } from "@/config/schema";
import type { PlatePalette } from "@/config/theme";
import { formatNaira } from "@/lib/format";

type PricingPickerProps = {
  plans: Plan[];
  colors: PlatePalette;
  className?: string;
  title?: string;
  description?: string;
  ctaText?: string;
  onPlanSelect?: (plan: Plan) => void;
  planHrefs?: Record<string, string>;
};

function getAllFeatures(plans: Plan[]): string[] {
  return [...new Set(plans.flatMap((plan) => plan.features))];
}

function getIncludedFeatures(plan: Plan, allFeatures: string[]): string[] {
  return allFeatures.filter((feature) => plan.features.includes(feature));
}

function getMissingFeatures(plan: Plan, allFeatures: string[]): string[] {
  return allFeatures.filter((feature) => !plan.features.includes(feature));
}

export function PricingPicker({
  plans,
  colors,
  className = "",
  title = "Choose your plan",
  description = "Compare membership options and find the right fit for your goals.",
  ctaText = "Get started",
  onPlanSelect,
  planHrefs,
}: PricingPickerProps) {
  const initial = plans.find((plan) => plan.highlighted) ?? plans[0];
  const [selectedSlug, setSelectedSlug] = useState(initial?.slug ?? "");
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);

  const activeSlug = hoveredSlug ?? selectedSlug;
  const activePlan = plans.find((plan) => plan.slug === activeSlug) ?? plans[0];
  const allFeatures = useMemo(() => getAllFeatures(plans), [plans]);
  const activeIncluded = useMemo(() => getIncludedFeatures(activePlan, allFeatures), [activePlan, allFeatures]);
  const activeMissing = useMemo(() => getMissingFeatures(activePlan, allFeatures), [activePlan, allFeatures]);

  const handleSelect = (plan: Plan) => {
    setSelectedSlug(plan.slug);
    setHoveredSlug(null);
    onPlanSelect?.(plan);
  };

  if (!activePlan || plans.length === 0) return null;

  return (
    <section className={`pricing-picker ${className}`} aria-labelledby="pricing-picker-title">
      <header className="pricing-picker__header">
        <h2 id="pricing-picker-title" className="pricing-picker__title">
          {title}
        </h2>
        <p className="pricing-picker__description">{description}</p>
      </header>

      <div className="pricing-picker__layout">
        {/* Plan List */}
        <fieldset className="pricing-picker__plans" onMouseLeave={() => setHoveredSlug(null)}>
          <legend className="sr-only">Choose a plan to preview</legend>
          {plans.map((plan) => {
            const isSelected = plan.slug === selectedSlug;
            const isHovered = plan.slug === hoveredSlug;
            const isActive = isSelected || isHovered;

            return (
              <TiltCard
                key={plan.slug}
                maxTilt={2}
                className={[
                  "pricing-picker__plan",
                  isSelected ? "is-selected" : "",
                  isHovered ? "is-hovered" : "",
                  plan.highlighted ? "is-highlighted" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onMouseEnter={() => setHoveredSlug(plan.slug)}
                onMouseLeave={() => setHoveredSlug(null)}
                onClick={() => handleSelect(plan)}
              >
                <input
                  className="sr-only"
                  type="radio"
                  name="pricing-plan"
                  id={`pricing-plan-${plan.slug}`}
                  value={plan.slug}
                  checked={isSelected}
                  onChange={() => handleSelect(plan)}
                  onFocus={() => setHoveredSlug(plan.slug)}
                />
                <label className="pricing-picker__plan-body" htmlFor={`pricing-plan-${plan.slug}`}>
                  <div className="pricing-picker__plan-head">
                    <span className="pricing-picker__plan-name">{plan.name}</span>
                    {plan.highlighted && (
                      <Badge tone="primary" className="pricing-picker__badge">
                        Most popular
                      </Badge>
                    )}
                  </div>
                  <div className="pricing-picker__plan-price">
                    <strong>{formatNaira(plan.priceNaira)}</strong>
                    <span>{plan.billingPeriod}</span>
                  </div>
                  <ul className="pricing-picker__plan-features">
                    {plan.features.slice(0, 4).map((feature) => (
                      <li key={feature}>
                        <CheckIcon size={14} aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                    {plan.features.length > 4 && (
                      <li className="pricing-picker__plan-more">
                        +{plan.features.length - 4} more features
                      </li>
                    )}
                  </ul>
                </label>
              </TiltCard>
            );
          })}
        </fieldset>

        {/* Live Detail Panel */}
        <div className="pricing-picker__detail" aria-live="polite">
          <div className="pricing-picker__detail-inner">
            {/* Visual Preview */}
            <div className="pricing-picker__visual">
              <PlansVisual
                plateCount={activePlan.plateCount}
                plateTone={activePlan.plateTone}
                colors={colors}
                planName={activePlan.name}
              />
              <p className="pricing-picker__visual-status" aria-live="polite">
                Previewing <strong>{activePlan.name}</strong>: {activePlan.plateCount} plates per side
              </p>
            </div>

            {/* Plan Details */}
            <div className="pricing-picker__info">
              <div className="pricing-picker__info-head">
                <span className="pricing-picker__info-name">{activePlan.name}</span>
                {activePlan.highlighted && (
                  <Badge tone="primary" className="pricing-picker__info-badge">
                    Most popular
                  </Badge>
                )}
              </div>
              <div className="pricing-picker__info-price">
                <strong>{formatNaira(activePlan.priceNaira)}</strong>
                <span>{activePlan.billingPeriod}</span>
              </div>

              {/* Full Feature List */}
              <div className="pricing-picker__full-features">
                <h4 className="pricing-picker__features-title">What&apos;s included</h4>
                <ul className="pricing-picker__features-list">
                  {allFeatures.map((feature) => {
                    const included = activeIncluded.includes(feature);
                    return (
                      <li key={feature} className={included ? "included" : "excluded"}>
                        <span className="pricing-picker__feature-icon">
                          {included ? (
                            <CheckIcon size={16} aria-hidden="true" />
                          ) : (
                            <ChevronRightIcon size={16} aria-hidden="true" />
                          )}
                        </span>
                        <span className="pricing-picker__feature-text">{feature}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* CTA */}
              <Magnetic className="magnetic--block">
                <ButtonLink
                  href={planHrefs?.[activePlan.slug] ?? `/join?plan=${activePlan.slug}`}
                  variant={activePlan.highlighted ? "primary" : "secondary"}
                  className="pricing-picker__cta btn--full"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelect(activePlan);
                  }}
                >
                  {ctaText} {activePlan.name}
                  <ChevronRightIcon size={17} aria-hidden="true" />
                </ButtonLink>
              </Magnetic>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}