import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { getContent } from "@/server/content";
import { getPageViewer } from "@/server/authz";
import { getPricingTierForActor } from "@/server/pricing";
import { makePlan, makeSiteContent } from "@/test/site-content";
import { renderPage } from "@/test/render-page";
import PricingPage from "./page";

vi.mock("@/server/content", async () => {
  const actual = await vi.importActual<typeof import("@/server/content")>("@/server/content");
  return { ...actual, getContent: vi.fn(), findProgram: vi.fn() };
});
vi.mock("@/server/membership-service", async () => {
  const actual = await vi.importActual<typeof import("@/server/membership-service")>(
    "@/server/membership-service",
  );
  return { ...actual, getPublishedMembershipPlans: vi.fn() };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/server/authz", async () => {
  const actual = await vi.importActual<typeof import("@/server/authz")>("@/server/authz");
  return { ...actual, getPageViewer: vi.fn() };
});
// The tier is a server read over account records; this page test supplies it directly.
vi.mock("@/server/pricing", () => ({ getPricingTierForActor: vi.fn() }));

const publishedPlans = [
  makePlan("64b000000000000000000001", {
    name: "Sample Day Pass",
    priceNaira: 1_000,
    duration: 1,
    durationUnit: "day",
  }),
  makePlan("64b000000000000000000002", { name: "Sample Monthly", priceNaira: 25_000 }),
];
const dayId = publishedPlans[0]._id.toHexString();
const monthId = publishedPlans[1]._id.toHexString();

async function render(
  tier: "student" | "new-member" | "standard" = "standard",
  viewer: { userId: string; role: string } | null =
    tier === "standard" ? null : { userId: "member-1", role: "Member" },
) {
  vi.mocked(getPageViewer).mockResolvedValue(viewer as never);
  vi.mocked(getPricingTierForActor).mockResolvedValue(tier);
  return renderPage(await PricingPage());
}

describe("/pricing membership content", () => {
  beforeEach(() => {
    vi.mocked(getContent).mockResolvedValue(makeSiteContent());
    vi.mocked(getPublishedMembershipPlans).mockResolvedValue(publishedPlans as never);
  });

  it("displays published plans with their price and call to action", async () => {
    const html = await render();

    expect(html).toContain('class="pricing-plans');
    expect(html).toContain("pricing-plans__card");
    expect(html).toContain("Sample Monthly");
    expect(html).toContain("₦25,000");
    expect(html).toContain("/month");
    expect(html).toContain("Unlimited gym access");
    expect(html).toContain('aria-label="Get membership — Sample Monthly"');
    expect(html).not.toContain("empty-state");
  });

  it("reaches sign-up in one click for a visitor and keeps the chosen plan", async () => {
    const html = await render();

    // The card used to point at /join, which renders the same plan grid again: a visitor had to
    // click two identical buttons before anything could be bought. Each card now names the
    // destination and carries its own plan through registration.
    expect(html).toContain(`href="/register?next=%2Fmembership&amp;plan=${monthId}"`);
    expect(html).toContain(`href="/register?next=%2Fmembership&amp;plan=${dayId}"`);
    expect(html).not.toContain('href="/join?plan=');
  });

  it("sends a signed-in member to the member workspace with their chosen plan", async () => {
    const html = await render("student");

    expect(html).toContain(`href="/membership?plan=${monthId}"`);
    expect(html).toContain(`href="/membership?plan=${dayId}"`);
    expect(html).not.toContain('href="/register?');
  });

  it("routes a staff account to the dashboard that answers for its own role", async () => {
    const html = await render("standard", { userId: "staff-1", role: "Administrator" });

    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain('href="/register?');
    expect(html).not.toContain('href="/membership?plan=');
  });

  it("gives the monthly plan the anchor treatment and leaves the rest unfeatured", async () => {
    const html = await render();

    expect(html).toContain('data-variant="day"');
    expect(html).toContain('data-variant="month"');
    expect(html.match(/class="pricing-plans__card is-featured"/g)).toHaveLength(1);
    expect(html).toContain("Most popular");
  });

  it("shows a visitor list prices and explains the discount without implying it applies", async () => {
    const html = await render();

    expect(html).toContain("Standard rates");
    expect(html).toContain('data-applied="false"');
    expect(html).not.toContain("pricing-plans__was");
    expect(html).not.toContain("₦20,000");
    expect(html).not.toContain("Student discount");
  });

  it("shows a student account the reduced price beside the struck list price", async () => {
    const html = await render("student");

    // ₦25,000 monthly at twenty percent, and ₦1,000 daily at twenty percent.
    expect(html).toContain("₦20,000");
    expect(html).toContain("₦800");
    expect(html).toContain("Student discount");
    expect(html).toContain("−20%");
    expect(html).toContain('data-applied="true"');
    // The undiscounted figure is still stated, so the saving is checkable.
    expect(html).toContain("<s>₦25,000</s>");
    expect(html).toContain('<span class="sr-only">List price </span>');
  });

  it("shows a non-student new account the joining rate instead of the student rate", async () => {
    const html = await render("new-member");

    expect(html).toContain("₦22,500");
    expect(html).toContain("New member discount");
    expect(html).toContain("−10%");
    expect(html).not.toContain("₦20,000");
    expect(html).not.toContain("Student discount");
  });

  it("shows the unpublished empty state instead of pricing when no plan is published", async () => {
    vi.mocked(getPublishedMembershipPlans).mockResolvedValue([]);
    const html = await render();

    expect(html).toContain('class="empty-state__title"');
    expect(html).toContain("Membership options not published");
    expect(html).toContain("Pricing and plan details have not been configured.");
    expect(html).not.toContain("pricing-plans");
    expect(html).not.toContain("Get membership");
    expect(html).not.toMatch(/₦\d/);
  });
});
