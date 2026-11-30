"use client";

import { useState } from "react";
import { CheckIcon } from "@/components/ui/Icons";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { Plan } from "@/config/schema";
import type { PlatePalette } from "@/config/theme";
import { formatNaira } from "@/lib/format";
import { PlansVisual } from "./PlansVisual";

export function PlanPicker({ plans, colors }: { plans: Plan[]; colors: PlatePalette }) {
  const initial = plans.find((plan) => plan.highlighted) ?? plans[0];
  const [selected, setSelected] = useState(initial?.slug ?? "");
  const [hovered, setHovered] = useState<string | null>(null);
  const active = plans.find((plan) => plan.slug === (hovered ?? selected)) ?? plans[0];

  if (!active) return null;

  return (
    <div className="plans-layout">
      <div className="plans-visual">
        <PlansVisual
          plateCount={active.plateCount}
          plateTone={active.plateTone}
          colors={colors}
          planName={active.name}
        />
        <p className="plans-visual__status" aria-live="polite">
          Previewing {active.name}: {active.plateCount} plates per side.
        </p>
      </div>

      <fieldset className="plan-fieldset" onMouseLeave={() => setHovered(null)}>
        <legend className="sr-only">Choose a plan to preview</legend>
        {plans.map((plan) => {
          const isSelected = plan.slug === selected;
          return (
            <div
              key={plan.slug}
              className={[
                "plan-card",
                isSelected ? "is-selected" : "",
                plan.highlighted ? "is-highlighted" : "",
              ]
              .filter(Boolean)
              .join(" ")
            }
            onMouseEnter={() => setHovered(plan.slug)}
          >
              <input
                className="plan-card__input sr-only"
                type="radio"
                name="plan-preview"
                id={`plan-${plan.slug}`}
                value={plan.slug}
                checked={isSelected}
                onChange={() => setSelected(plan.slug)}
                onFocus={() => setHovered(plan.slug)}
                onBlur={() => setHovered(null)}
              />
              <label className="plan-card__body" htmlFor={`plan-${plan.slug}`}>
                <span className="plan-card__head">
                  <span className="plan-card__name">{plan.name}</span>
                  {plan.highlighted ? <Badge tone="primary">Most popular</Badge> : null}
                </span>
                <span className="plan-card__price">
                  <strong>{formatNaira(plan.priceNaira)}</strong>
                  <span>{plan.billingPeriod}</span>
                </span>
                <ul className="plan-card__features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <CheckIcon size={16} aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </label>
              <div className="plan-card__footer">
                <ButtonLink
                  href={`/join?plan=${plan.slug}`}
                  variant={plan.highlighted ? "primary" : "secondary"}
                  className="btn--full"
                >
                  Choose {plan.name}
                </ButtonLink>
              </div>
            </div>
          );
        })}
      </fieldset>
    </div>
  );
}