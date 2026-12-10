import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { getContent } from "@/server/content";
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

const publishedPlans = [
  makePlan("64b000000000000000000001", {
    name: "Sample Day Pass",
    priceNaira: 2_000,
    duration: 1,
    durationUnit: "day",
  }),
  makePlan("64b000000000000000000002", { name: "Sample Monthly", priceNaira: 25_000 }),
];

async function render() {
  return renderPage(await PricingPage());
}

describe("/pricing membership content", () => {
  beforeEach(() => {
    vi.mocked(getContent).mockResolvedValue(makeSiteContent());
  });

  it("displays published plans with their price and call to action", async () => {
    vi.mocked(getPublishedMembershipPlans).mockResolvedValue(publishedPlans as never);
    const html = await render();

    expect(html).toContain('class="pricing-plans');
    expect(html).toContain("Sample Monthly");
    expect(html).toContain("₦25,000");
    expect(html).toContain("/month");
    expect(html).toContain("Unlimited gym access");
    expect(html).toContain('aria-label="Get membership — Sample Monthly"');
    expect(html).not.toContain("empty-state");
  });

  it("routes each plan call to action to the selected plan", async () => {
    vi.mocked(getPublishedMembershipPlans).mockResolvedValue(publishedPlans as never);
    const html = await render();

    expect(html).toContain('href="/join?plan=64b000000000000000000002"');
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
