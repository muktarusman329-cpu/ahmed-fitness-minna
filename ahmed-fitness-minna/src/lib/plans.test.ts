import { describe, expect, it } from "vitest";
import {
  formatPlanDuration,
  getLeadInterests,
  toEnquiryOptions,
  toPickerPlans,
  type PublishedPlanLike,
} from "./plans";

function publishedPlan(overrides: Partial<PublishedPlanLike> = {}): PublishedPlanLike {
  return {
    _id: { toHexString: () => "plan-object-id" },
    name: "Monthly membership",
    priceNaira: 15000,
    duration: 1,
    durationUnit: "month",
    benefits: ["Gym floor access"],
    ...overrides,
  };
}

describe("published plan mapping", () => {
  it("formats singular and plural durations", () => {
    expect(formatPlanDuration({ duration: 1, durationUnit: "month" })).toBe("1 month");
    expect(formatPlanDuration({ duration: 3, durationUnit: "month" })).toBe("3 months");
  });

  it("maps a published plan into the public picker shape", () => {
    expect(toPickerPlans([publishedPlan()])).toEqual([
      {
        slug: "plan-object-id",
        name: "Monthly membership",
        priceNaira: 15000,
        billingPeriod: "1 month",
        features: ["Gym floor access"],
        highlighted: false,
        plateCount: 2,
        plateTone: "primary",
      },
    ]);
  });

  it("maps enquiry options and validates against published plan ids", () => {
    const plans = [
      publishedPlan(),
      publishedPlan({ _id: { toHexString: () => "second-plan" }, name: "Annual membership" }),
    ];

    expect(toEnquiryOptions(plans)).toEqual([
      { slug: "plan-object-id", name: "Monthly membership" },
      { slug: "second-plan", name: "Annual membership" },
    ]);
    expect(getLeadInterests(plans)).toEqual([
      "plan-object-id",
      "second-plan",
      "general-enquiry",
    ]);
  });

  it("offers only general enquiry interest when no plan is published", () => {
    expect(getLeadInterests([])).toEqual(["general-enquiry"]);
  });
});
