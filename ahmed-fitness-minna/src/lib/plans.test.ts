import { describe, expect, it } from "vitest";
import {
  formatPlanDuration,
  getLeadInterests,
  joinHref,
  membershipHref,
  planPurchaseHref,
  signUpHref,
  toEnquiryOptions,
  withPlanParam,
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

const PLAN = "a".repeat(24);
const NOT_A_PLAN = "not-a-published-plan";

describe("public call to action destinations", () => {
  it("sends a signed-out visitor to registration with the plan they chose", () => {
    expect(signUpHref(PLAN)).toBe(`/register?next=%2Fmembership&plan=${PLAN}`);
    expect(signUpHref()).toBe("/register?next=%2Fmembership");
    expect(planPurchaseHref(null, PLAN)).toBe(signUpHref(PLAN));
  });

  it("refuses to forward a plan identifier that is not a published plan shape", () => {
    // A stray string in the address bar must not become a plan the next screen trusts.
    expect(signUpHref(NOT_A_PLAN)).toBe("/register?next=%2Fmembership");
    expect(membershipHref(NOT_A_PLAN)).toBe("/membership");
    expect(planPurchaseHref(null, NOT_A_PLAN)).toBe("/register?next=%2Fmembership");
  });

  it("keeps a member on the member workspace, on the plan they picked", () => {
    expect(planPurchaseHref({ role: "Member" }, PLAN)).toBe(`/membership?plan=${PLAN}`);
    expect(joinHref({ role: "Member" })).toBe("/membership");
  });

  it("routes signed-in staff through the dashboard that resolves their own role", () => {
    for (const role of ["Owner", "Administrator", "Reception", "Trainer"]) {
      expect(planPurchaseHref({ role }, PLAN)).toBe("/dashboard");
      expect(joinHref({ role })).toBe("/dashboard");
    }
  });

  it("re-adds the chosen plan to the sign-up destination without opening a redirect", () => {
    expect(withPlanParam("/membership", PLAN)).toBe(`/membership?plan=${PLAN}`);
    expect(withPlanParam("/membership", NOT_A_PLAN)).toBe("/membership");
    expect(withPlanParam("/membership", undefined)).toBe("/membership");
    // A destination that already carries a query is left alone, so the plan can never
    // be smuggled into a URL the sign-up form invented.
    expect(withPlanParam("/account?tab=billing", PLAN)).toBe("/account?tab=billing");
  });
});
