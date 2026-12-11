/** Minimal shape shared by persisted plans without importing the server module. */
export type PublishedPlanLike = {
  _id: { toHexString(): string };
  name: string;
  priceNaira: number;
  /** Optional because the enquiry and picker mappings predate it; the card omits the blurb if absent. */
  description?: string;
  duration: number;
  durationUnit: string;
  benefits: string[];
};

export function formatPlanDuration(plan: Pick<PublishedPlanLike, "duration" | "durationUnit">): string {
  return `${plan.duration} ${plan.durationUnit}${plan.duration === 1 ? "" : "s"}`;
}

/** Maps published database plans to the enquiry option shape; the DB is the only plan source. */
export function toEnquiryOptions(
  plans: PublishedPlanLike[],
): { slug: string; name: string }[] {
  return plans.map((plan) => ({ slug: plan._id.toHexString(), name: plan.name }));
}

/** Enquiry interests accepted by the lead API: every published plan id plus a general option. */
export function getLeadInterests(plans: PublishedPlanLike[]): string[] {
  return [...plans.map((plan) => plan._id.toHexString()), "general-enquiry"];
}
