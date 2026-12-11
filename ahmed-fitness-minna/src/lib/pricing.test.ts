import { describe, expect, it } from "vitest";
import {
  PRICING_DISCOUNT_BASIS_POINTS,
  discountLabelFor,
  formatDiscountPercent,
  priceForTier,
  pricingCardVariant,
  pricingTierFromFacts,
  toPricedPlans,
  type PricingTier,
} from "./pricing";
import { type PublishedPlanLike } from "./plans";

function publishedPlan(overrides: Partial<PublishedPlanLike> = {}): PublishedPlanLike {
  return {
    _id: { toHexString: () => "plan-object-id" },
    name: "Monthly Membership",
    priceNaira: 25_000,
    duration: 1,
    durationUnit: "month",
    benefits: ["Unlimited gym access"],
    ...overrides,
  };
}

/** The five rates the gym published, in the order the owner supplied them. */
const lineup = [
  { name: "Daily Pass", priceNaira: 1_000, duration: 1, durationUnit: "day" },
  { name: "Monthly Membership", priceNaira: 25_000, duration: 1, durationUnit: "month" },
  { name: "Quarterly Membership", priceNaira: 75_000, duration: 3, durationUnit: "month" },
  { name: "Student Semester", priceNaira: 75_000, duration: 3, durationUnit: "month" },
  { name: "Annual Membership", priceNaira: 300_000, duration: 12, durationUnit: "month" },
] as const;

describe("discount rates", () => {
  it("keeps one basis-point definition per tier", () => {
    expect(PRICING_DISCOUNT_BASIS_POINTS).toEqual({
      student: 2_000,
      "new-member": 1_000,
      standard: 0,
    });
  });

  it("renders a basis-point rate as a whole-number percentage", () => {
    expect(formatDiscountPercent(2_000)).toBe("20%");
    expect(formatDiscountPercent(1_000)).toBe("10%");
    expect(formatDiscountPercent(0)).toBe("0%");
    expect(formatDiscountPercent(750)).toBe("7.5%");
  });

  it("names a reduction only where one actually applies", () => {
    expect(discountLabelFor("student", 20)).toBe("Student discount");
    expect(discountLabelFor("new-member", 10)).toBe("New member discount");
    expect(discountLabelFor("standard", 0)).toBeNull();
    expect(discountLabelFor(undefined, 20)).toBeNull();
    expect(discountLabelFor("student", 0)).toBeNull();
  });
});

describe("tier resolution", () => {
  it("gives a student account the student rate for as long as it exists", () => {
    expect(pricingTierFromFacts({ student: true })).toBe("student");
    // A student rate is tied to the person, so paying for a membership does not spend it.
    expect(pricingTierFromFacts({ student: true, hasActivatedSubscription: true })).toBe("student");
  });

  it("gives a non-student account the joining rate until its first paid membership", () => {
    expect(pricingTierFromFacts({ student: false })).toBe("new-member");
    expect(pricingTierFromFacts({ student: false, hasActivatedSubscription: false })).toBe("new-member");
    expect(pricingTierFromFacts({ student: false, hasActivatedSubscription: true })).toBe("standard");
  });

  it("refuses a discount to an account that was never asked", () => {
    // Legacy, staff and social accounts carry no declaration; logging in again must not mint a rate.
    expect(pricingTierFromFacts({})).toBe("standard");
    expect(pricingTierFromFacts({ student: undefined, hasActivatedSubscription: false })).toBe("standard");
    expect(pricingTierFromFacts({ hasActivatedSubscription: true })).toBe("standard");
  });

  it("resolves one rate rather than combining the two", () => {
    const facts = { student: true, hasActivatedSubscription: true };
    const matches = (["student", "new-member", "standard"] as PricingTier[]).filter(
      (tier) => tier === pricingTierFromFacts(facts),
    );
    expect(matches).toEqual(["student"]);
  });
});

describe("tiered prices for the published lineup", () => {
  // Every row is the figure the owner expects on the card and at the till.
  const expected: Record<string, { student: number; "new-member": number }> = {
    "Daily Pass": { student: 800, "new-member": 900 },
    "Monthly Membership": { student: 20_000, "new-member": 22_500 },
    "Quarterly Membership": { student: 60_000, "new-member": 67_500 },
    "Student Semester": { student: 60_000, "new-member": 67_500 },
    "Annual Membership": { student: 240_000, "new-member": 270_000 },
  };

  for (const plan of lineup) {
    it(`lists ${plan.name} at ₦${plan.priceNaira} with the discounts the tiers promise`, () => {
      const standard = priceForTier(plan.priceNaira, "standard");
      expect(standard).toMatchObject({
        basePriceNaira: plan.priceNaira,
        priceNaira: plan.priceNaira,
        savedNaira: 0,
        discountPercent: 0,
      });

      for (const tier of ["student", "new-member"] as const) {
        const priced = priceForTier(plan.priceNaira, tier);
        expect(priced.priceNaira, `${plan.name} at ${tier}`).toBe(expected[plan.name][tier]);
        expect(priced.basePriceNaira).toBe(plan.priceNaira);
        expect(priced.savedNaira).toBe(plan.priceNaira - priced.priceNaira);
        expect(Number.isInteger(priced.priceNaira)).toBe(true);
      }
    });
  }

  it("applies one rate instead of compounding student and new-member", () => {
    // Twenty then ten percent would be ₦18,000; the tier is chosen, never added up.
    expect(priceForTier(25_000, "student").priceNaira).toBe(20_000);
    expect(priceForTier(25_000, "new-member").priceNaira).toBe(22_500);
    expect(priceForTier(25_000, "student").priceNaira).toBeGreaterThan(
      Math.round(25_000 * 0.7),
    );
  });

  it("rounds a fractional naira to the nearest whole naira", () => {
    expect(priceForTier(95, "new-member")).toMatchObject({ priceNaira: 86, savedNaira: 9 });
    expect(priceForTier(1_005, "student")).toMatchObject({ priceNaira: 804, savedNaira: 201 });
  });

  it("falls back to a harmless list price for an unusable figure", () => {
    expect(priceForTier(Number.NaN, "student").priceNaira).toBe(0);
    expect(priceForTier(Infinity, "student").priceNaira).toBe(0);
    expect(priceForTier(-500, "student")).toMatchObject({ priceNaira: 0, savedNaira: 0 });
  });
});

describe("card treatment selection", () => {
  it("derives the treatment from the plan itself", () => {
    expect(pricingCardVariant({ name: "Daily Pass", duration: 1, durationUnit: "day" })).toBe("day");
    expect(pricingCardVariant({ name: "Monthly Membership", duration: 1, durationUnit: "month" })).toBe("month");
    expect(pricingCardVariant({ name: "Quarterly Membership", duration: 3, durationUnit: "month" })).toBe("quarter");
    expect(pricingCardVariant({ name: "Annual Membership", duration: 12, durationUnit: "month" })).toBe("annual");
    expect(pricingCardVariant({ name: "Annual Membership", duration: 1, durationUnit: "year" })).toBe("annual");
  });

  it("prefers the student treatment over the duration it happens to run for", () => {
    expect(pricingCardVariant({ name: "Student Semester", duration: 3, durationUnit: "month" })).toBe("student");
    expect(pricingCardVariant({ name: "Student Annual", duration: 12, durationUnit: "month" })).toBe("student");
  });

  it("keeps a plan the gym adds later on a sensible treatment", () => {
    expect(pricingCardVariant({ name: "Fortnight Access", duration: 14, durationUnit: "day" })).toBe("classic");
    expect(pricingCardVariant({ name: "Weekend Intensive", duration: 3, durationUnit: "day" })).toBe("day");
    expect(pricingCardVariant({ name: "Six Month Commitment", duration: 6, durationUnit: "month" })).toBe("quarter");
    expect(pricingCardVariant({ name: "Semester Block", duration: 2, durationUnit: "quarter" })).toBe("classic");
  });
});

describe("plans to displayable cards", () => {
  it("carries the plan's own identity, benefits and billing period through", () => {
    const [card] = toPricedPlans([publishedPlan({ description: "Train all month." })], "standard");
    expect(card).toMatchObject({
      slug: "plan-object-id",
      name: "Monthly Membership",
      priceNaira: 25_000,
      basePriceNaira: 25_000,
      billingPeriod: "1 month",
      features: ["Unlimited gym access"],
      description: "Train all month.",
      discountPercent: 0,
      discountLabel: null,
      savedNaira: 0,
      variant: "month",
      highlighted: false,
    });
  });

  it("names the reduction the card is showing", () => {
    const [student] = toPricedPlans([publishedPlan()], "student");
    expect(student).toMatchObject({
      priceNaira: 20_000,
      savedNaira: 5_000,
      discountPercent: 20,
      discountLabel: "Student discount",
    });

    const [joiner] = toPricedPlans([publishedPlan()], "new-member");
    expect(joiner).toMatchObject({
      priceNaira: 22_500,
      savedNaira: 2_500,
      discountPercent: 10,
      discountLabel: "New member discount",
    });
  });

  it("shows a list price with no reduction label for an unclassified visitor", () => {
    const cards = toPricedPlans(
      lineup.map((plan, index) => publishedPlan({ ...plan, _id: { toHexString: () => `plan-${index}` } })),
      "standard",
    );
    expect(cards).toHaveLength(lineup.length);
    expect(cards.every((card) => card.discountLabel === null)).toBe(true);
    expect(cards.map((card) => card.variant)).toEqual(["day", "month", "quarter", "student", "annual"]);
  });

  it("keeps a plan with no confirmed benefits claimable but unlisted", () => {
    const [card] = toPricedPlans([publishedPlan({ benefits: [] })], "standard");
    expect(card?.features).toEqual([]);
    // An absent description is not the same as an empty one on the way in, but is on the way out.
    expect(card?.description).toBe("");
  });
});
