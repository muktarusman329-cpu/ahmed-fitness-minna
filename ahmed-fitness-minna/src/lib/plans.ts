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

/**
 * The one definition of where a public call to action leads. Every entry point — the
 * header, the hero, both pricing grids — resolves its href here so a visitor reaches
 * the place a purchase actually happens in a single click, and so no screen can
 * invent a fourth destination. `/dashboard` is used rather than a per-role path
 * because it is the route that already dispatches by the viewer's real role.
 */
export const SIGN_IN_PATH = "/login";
export const SIGN_UP_PATH = "/register";
export const DASHBOARD_PATH = "/dashboard";
export const MEMBERSHIP_PATH = "/membership";

/** Plan identifiers handed between screens are published ObjectId hex strings. */
const PLAN_ID = /^[a-f\d]{24}$/i;

/** The server-resolved viewer of a public page: `null` means nobody is signed in. */
export type PublicViewer = { role: string } | null;

/** Registration for a fresh visitor, aimed at the membership workspace it feeds. */
export function signUpHref(planId?: string): string {
  const params = new URLSearchParams({ next: MEMBERSHIP_PATH });
  if (planId && PLAN_ID.test(planId)) params.set("plan", planId);
  return `${SIGN_UP_PATH}?${params.toString()}`;
}

/** The member workspace, optionally with the plan the visitor already chose. */
export function membershipHref(planId?: string): string {
  return planId && PLAN_ID.test(planId)
    ? `${MEMBERSHIP_PATH}?plan=${encodeURIComponent(planId)}`
    : MEMBERSHIP_PATH;
}

/** Where "get this plan" leads for whoever is looking at it. */
export function planPurchaseHref(viewer: PublicViewer, planId: string): string {
  if (!viewer) return signUpHref(planId);
  return viewer.role === "Member" ? membershipHref(planId) : DASHBOARD_PATH;
}

/** Where a general "join" call to action leads for whoever is looking at it. */
export function joinHref(viewer: PublicViewer): string {
  if (!viewer) return signUpHref();
  return viewer.role === "Member" ? MEMBERSHIP_PATH : DASHBOARD_PATH;
}

/**
 * Carries a chosen plan through registration. Only a well-formed id is appended, and
 * a destination that already carries a query is left alone, so the sign-up redirect
 * can never be widened into an arbitrary URL.
 */
export function withPlanParam(path: string, planId: string | undefined): string {
  if (!planId || !PLAN_ID.test(planId)) return path;
  if (path.includes("?") || path.includes("#")) return path;
  return `${path}?plan=${encodeURIComponent(planId)}`;
}
