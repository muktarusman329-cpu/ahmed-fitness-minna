import { beforeEach, describe, expect, it, vi } from "vitest";
import { getContent } from "@/server/content";
import { getPageViewer } from "@/server/authz";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { makePlan, makeSiteContent } from "@/test/site-content";
import { renderPage } from "@/test/render-page";
import HomePage from "./page";

vi.mock("@/server/content", async () => {
  const actual = await vi.importActual<typeof import("@/server/content")>("@/server/content");
  return { ...actual, getContent: vi.fn(), findProgram: vi.fn(), findTrainer: vi.fn() };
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

const publishedPlans = [
  makePlan("64b000000000000000000001", { name: "Sample Day Pass", priceNaira: 1_000 }),
  makePlan("64b000000000000000000002", { name: "Sample Monthly", priceNaira: 25_000 }),
];
const dayId = publishedPlans[0]._id.toHexString();
const monthId = publishedPlans[1]._id.toHexString();

async function render(viewer: { userId: string; role: string } | null) {
  vi.mocked(getPageViewer).mockResolvedValue(viewer as never);
  return renderPage(await HomePage());
}

function heroHref(html: string): string {
  const actions = html.slice(html.indexOf('class="hero__actions"'));
  return actions.match(/href="([^"]+)"/)?.[1] ?? "";
}

function planCardHrefs(html: string): string[] {
  return [...html.matchAll(/class="plan-card__footer"[\s\S]*?href="([^"]+)"/g)].map(
    (match) => match[1],
  );
}

describe("/ landing page entry points", () => {
  beforeEach(() => {
    vi.mocked(getContent).mockResolvedValue(makeSiteContent());
    vi.mocked(getPublishedMembershipPlans).mockResolvedValue(publishedPlans as never);
  });

  it("takes the hero call to action straight to registration for a visitor", async () => {
    const html = await render(null);

    expect(heroHref(html)).toBe("/register?next=%2Fmembership");
    // The secondary action is untouched: only the destination of the join action changed.
    expect(html).toContain('href="/programs"');
  });

  it("keeps the hero design intact while aiming it elsewhere", async () => {
    const html = await render(null);

    expect(html).toContain("hero--slider");
    expect(html).toContain("btn--primary btn--large");
    expect(html).toContain("Explore programs");
  });

  it("sends a signed-in member to their membership area from the hero", async () => {
    const html = await render({ userId: "member-1", role: "Member" });

    expect(heroHref(html)).toBe("/membership");
  });

  it("sends signed-in staff to the dashboard that resolves their role", async () => {
    const html = await render({ userId: "staff-1", role: "Administrator" });

    expect(heroHref(html)).toBe("/dashboard");
  });

  it("buys the exact plan a visitor picked, in one click, without losing it", async () => {
    const html = await render(null);

    expect(planCardHrefs(html)).toEqual([
      `/register?next=%2Fmembership&amp;plan=${dayId}`,
      `/register?next=%2Fmembership&amp;plan=${monthId}`,
    ]);
  });

  it("keeps a signed-in member's plan choice inside the member workspace", async () => {
    const html = await render({ userId: "member-1", role: "Member" });

    expect(planCardHrefs(html)).toEqual([
      `/membership?plan=${dayId}`,
      `/membership?plan=${monthId}`,
    ]);
  });
});
