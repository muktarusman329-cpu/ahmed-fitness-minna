import { formatPlanDuration, type PublishedPlanLike } from "@/lib/plans";
import type { Plan } from "@/config/schema";

/**
 * Which registration discount an account is entitled to. `standard` is the list price and is also
 * the answer for anybody we cannot classify: anonymous visitors, accounts provisioned by staff,
 * social sign-ups and every account created before the choice existed.
 */
export type PricingTier = "student" | "new-member" | "standard";

/**
 * Discount rates in basis points so a whole-naira result never depends on floating-point
 * percentage arithmetic. One definition serves the displayed price and the charged price, which is
 * what keeps the two from drifting apart.
 */
export const PRICING_DISCOUNT_BASIS_POINTS: Record<PricingTier, number> = {
  student: 2_000,
  "new-member": 1_000,
  standard: 0,
};

/** Screen-reader and card copy for a reduction. Never rendered for `standard`. */
export const PRICING_DISCOUNT_LABELS: Record<Exclude<PricingTier, "standard">, string> = {
  student: "Student discount",
  "new-member": "New member discount",
};

/** Reads as a rate in copy, so a headline and a card cannot state different figures. */
export function formatDiscountPercent(basisPoints: number): string {
  return `${basisPoints / 100}%`;
}

/**
 * Names a reduction for a surface that only holds a tier and a percentage, as the member workspace
 * does. Returns null for a list price so no caller has to guess whether to render the label.
 */
export function discountLabelFor(
  tier: PricingTier | undefined,
  discountPercent: number | undefined,
): string | null {
  if (!tier || !discountPercent || tier === "standard") return null;
  return PRICING_DISCOUNT_LABELS[tier];
}

/** How long a registration discount survives: until the account's first paid membership. */
export type PricingAccountFacts = {
  /**
   * The account type chosen at registration. `false` is an answer, not an absence: it says a new
   * non-student account, which is entitled to the joining rate. `undefined` means the account was
   * never asked, so it proves nothing in either direction.
   */
  student?: boolean;
  /** Any membership the account has actually paid for, which is what ends the joining rate. */
  hasActivatedSubscription?: boolean;
};

export function pricingTierFromFacts(facts: PricingAccountFacts): PricingTier {
  // Paid history is what spends the discount, and it spends both of them. A student rate is decided
  // when the account is created, so a returning student who renews is a returning member like any
  // other and goes back to list price rather than collecting the joining saving again.
  if (facts.hasActivatedSubscription) return "standard";
  // Only the answer given at registration picks which rate applies. An absent answer is not read as
  // "new" and not read as "returning": an account that was never asked simply cannot be classified,
  // so it keeps the list price.
  if (facts.student === true) return "student";
  if (facts.student === false) return "new-member";
  return "standard";
}

export type TieredPrice = {
  /** The plan's configured list price. */
  basePriceNaira: number;
  /** The amount checkout will charge and the amount every surface must display. */
  priceNaira: number;
  /** Whole naira taken off, so a card can say what the member saves. */
  savedNaira: number;
  /** 0 for a list price; 10 or 20 for a discounted one. */
  discountPercent: number;
};

/**
 * Applies a tier to a list price. Only one rate can ever be in play because the tier is chosen, not
 * added up: a student gets twenty percent, never twenty plus ten.
 */
export function priceForTier(basePriceNaira: number, tier: PricingTier): TieredPrice {
  const safeBase = Number.isFinite(basePriceNaira) ? Math.max(0, Math.round(basePriceNaira)) : 0;
  const basisPoints = PRICING_DISCOUNT_BASIS_POINTS[tier];
  const priceNaira = Math.round((safeBase * (10_000 - basisPoints)) / 10_000);
  return {
    basePriceNaira: safeBase,
    priceNaira,
    savedNaira: safeBase - priceNaira,
    discountPercent: basisPoints / 100,
  };
}

/** A published plan with the trusted prices for one tier already resolved. */
export type PricedPlan = Plan & {
  description: string;
  basePriceNaira: number;
  savedNaira: number;
  discountPercent: number;
  discountLabel: string | null;
  /** Presentation only: which card treatment the art direction gives this plan. Never a price input. */
  variant: PricingCardVariant;
};

/**
 * The five card treatments the pricing section art-directs. Chosen from the plan's own duration and
 * name, so a plan the gym adds later still lands on a sensible treatment instead of needing code.
 */
export type PricingCardVariant = "day" | "month" | "quarter" | "student" | "annual" | "classic";

export function pricingCardVariant(plan: {
  name: string;
  duration: number;
  durationUnit: string;
}): PricingCardVariant {
  if (/student/i.test(plan.name)) return "student";
  const months =
    plan.durationUnit === "year"
      ? plan.duration * 12
      : plan.durationUnit === "month"
        ? plan.duration
        : plan.durationUnit === "week"
          ? plan.duration / 4.345
          : plan.duration / 30;
  if (plan.durationUnit === "day" && plan.duration <= 7) return "day";
  if (months >= 12) return "annual";
  if (months >= 3) return "quarter";
  if (months >= 0.8) return "month";
  return "classic";
}

/**
 * The single place published plans become displayable cards. Callers hand it a tier that came from
 * the server; a percentage typed into the page cannot reach this function.
 */
export function toPricedPlans(plans: PublishedPlanLike[], tier: PricingTier): PricedPlan[] {
  return plans.map((plan) => {
    const priced = priceForTier(plan.priceNaira, tier);
    return {
      slug: plan._id.toHexString(),
      name: plan.name,
      priceNaira: priced.priceNaira,
      billingPeriod: formatPlanDuration(plan),
      features: plan.benefits,
      // Published plans carry no featured flag, so the picker's own rule decides the feature card.
      highlighted: false,
      plateCount: 2,
      plateTone: "primary",
      description: plan.description ?? "",
      basePriceNaira: priced.basePriceNaira,
      savedNaira: priced.savedNaira,
      discountPercent: priced.discountPercent,
      discountLabel: priced.discountPercent > 0 ? PRICING_DISCOUNT_LABELS[tier as Exclude<PricingTier, "standard">] : null,
      variant: pricingCardVariant(plan),
    };
  });
}
