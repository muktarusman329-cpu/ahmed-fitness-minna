import type { Plan } from "@/config/schema";

/** Minimal shape shared by persisted plans without importing the server module. */
export type PublishedPlanLike = {
  _id: { toHexString(): string };
  name: string;
  priceNaira: number;
  duration: number;
  durationUnit: string;
  benefits: string[];
};

export function formatPlanDuration(plan: Pick<PublishedPlanLike, "duration" | "durationUnit">): string {
  return `${plan.duration} ${plan.durationUnit}${plan.duration === 1 ? "" : "s"}`;
}

/** Maps published database plans to the public picker shape; this is the only plan source. */
export function toPickerPlans(plans: PublishedPlanLike[]): Plan[] {
  return plans.map((plan) => ({
    slug: plan._id.toHexString(),
    name: plan.name,
    priceNaira: plan.priceNaira,
    billingPeriod: formatPlanDuration(plan),
    features: plan.benefits,
    highlighted: false,
    plateCount: 2,
    plateTone: "primary",
  }));
}

export function toEnquiryOptions(
  plans: PublishedPlanLike[],
): { slug: string; name: string }[] {
  return plans.map((plan) => ({ slug: plan._id.toHexString(), name: plan.name }));
}

/** Enquiry interests accepted by the lead API: every published plan id plus a general option. */
export function getLeadInterests(plans: PublishedPlanLike[]): string[] {
  return [...plans.map((plan) => plan._id.toHexString()), "general-enquiry"];
}
