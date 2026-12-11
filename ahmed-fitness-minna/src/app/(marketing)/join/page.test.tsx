import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { getContent } from "@/server/content";
import { getPageViewer } from "@/server/authz";
import { getPricingTierForActor } from "@/server/pricing";
import { makePlan, makeSiteContent } from "@/test/site-content";
import { renderPage } from "@/test/render-page";
import JoinPage from "./page";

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
vi.mock("@/server/authz", async () => {
  const actual = await vi.importActual<typeof import("@/server/authz")>("@/server/authz");
  return { ...actual, getPageViewer: vi.fn() };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
// The tier is a server read over account records; these page tests supply it directly.
vi.mock("@/server/pricing", () => ({ getPricingTierForActor: vi.fn() }));

const plans = [
  makePlan("64b000000000000000000001", {
    name: "Sample Day Pass",
    priceNaira: 2_000,
    duration: 1,
    durationUnit: "day",
    benefits: ["Single session access"],
  }),
  makePlan("64b000000000000000000002", { name: "Sample Monthly" }),
];

/** The schema only accepts an enabled enquiry form when consent, copy and a privacy notice exist. */
const legal = {
  privacy: {
    title: "Sample Privacy Notice",
    intro: "SAMPLE CONTENT — placeholder notice for the enquiry fixture.",
    sections: [{ title: "SAMPLE: What this demo stores", paragraphs: ["SAMPLE PARAGRAPH — Enquiries are stored locally."] }],
  },
};

async function render(
  searchParams: { plan?: string } = {},
  options: {
    leadFormEnabled?: boolean;
    actor?: { role: string; userId: string } | null;
    published?: boolean;
    tier?: "student" | "new-member" | "standard";
  } = {},
) {
  const { leadFormEnabled = true, actor = null, published = true, tier = "standard" } = options;
  vi.mocked(getPublishedMembershipPlans).mockResolvedValue((published ? plans : []) as never);
  vi.mocked(getContent).mockResolvedValue(
    makeSiteContent({
      legal,
      leadForm: {
        enabled: leadFormEnabled,
        redirectToWhatsApp: false,
        consent: "SAMPLE CONSENT — we will only contact you about this enquiry.",
        successTitle: "Sample enquiry received",
        successBody: "SAMPLE CONTENT — staff can review this enquiry.",
        alreadyBody: "SAMPLE CONTENT — this enquiry already exists.",
      },
    }),
  );
  vi.mocked(getPageViewer).mockResolvedValue(actor as never);
  vi.mocked(getPricingTierForActor).mockResolvedValue(tier);
  const element = await JoinPage({ searchParams: Promise.resolve(searchParams) });
  return renderPage(createElement(ToastProvider, null, element));
}

describe("/join membership and enquiry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("offers each published plan and an enquiry form to a signed-out visitor", async () => {
    const html = await render();

    expect(html).toContain("Sample Monthly");
    expect(html).toContain('href="/register?next=%2Fmembership&amp;plan=64b000000000000000000002"');
    expect(html).toContain("Send an enquiry");
    expect(html).toContain('name="interest"');
    expect(html).toMatch(/<option value="64b000000000000000000001" selected[^>]*>Sample Day Pass<\/option>/);
    expect(html).toContain("Send request");
    expect(html).toContain("SAMPLE CONSENT");
    expect(html).not.toContain("Membership options not published");
  });

  it("labels every enquiry field and keeps the honeypot unlabelled for assistive tech", async () => {
    const html = await render();

    for (const label of ["Full name", "Phone number", "I’m interested in", "Message"]) {
      expect(html).toContain(label.trim());
    }
    expect(html).toContain('class="hp-field" aria-hidden="true"');
    expect(html).toContain('tabindex="-1"');
  });

  it("does not treat an unknown plan parameter as a selection", async () => {
    const html = await render({ plan: "not-a-real-plan" });

    expect(html).not.toContain('value="not-a-real-plan"');
    expect(html).toMatch(/<option value="64b000000000000000000001" selected[^>]*>Sample Day Pass<\/option>/);
    expect(html).toContain("Sample Monthly");
  });

  it("keeps a published plan parameter selected", async () => {
    const html = await render({ plan: "64b000000000000000000002" });

    expect(html).toMatch(/<option value="64b000000000000000000002" selected/);
  });

  it("sends an existing member to their membership page instead of registration", async () => {
    const html = await render({}, { actor: { role: "Member", userId: "member-1" } });

    expect(html).toContain('href="/membership?plan=');
    expect(html).not.toContain("/register?next=");
  });

  it("sends a signed-in staff member to the dashboard", async () => {
    const html = await render({}, { actor: { role: "Reception", userId: "reception-1" } });

    expect(html).toContain('href="/dashboard"');
  });

  it("hides the enquiry form and the pricing when nothing is published", async () => {
    const html = await render({}, { leadFormEnabled: false, published: false });

    expect(html).toContain("Membership options not published");
    expect(html).toContain("Pricing and plan details have not been configured.");
    expect(html).not.toContain("Send request");
    expect(html).not.toContain("pricing-plans");
    expect(html).not.toMatch(/₦\d/);
  });

  it("shows a visitor list prices and explains the discount without implying it applies", async () => {
    const html = await render();

    expect(html).toContain("₦25,000");
    expect(html).toContain("Standard rates");
    expect(html).toContain('data-applied="false"');
    expect(html).not.toContain("pricing-plans__was");
    expect(html).not.toContain("₦20,000");
  });

  it("shows a signed-in account the price its own tier resolves to", async () => {
    const student = await render(
      {},
      { actor: { role: "Member", userId: "member-1" }, tier: "student" },
    );
    expect(student).toContain("₦20,000");
    expect(student).toContain("Student discount");
    expect(student).toContain('data-applied="true"');

    const joiner = await render(
      {},
      { actor: { role: "Member", userId: "member-2" }, tier: "new-member" },
    );
    expect(joiner).toContain("₦22,500");
    expect(joiner).toContain("New member discount");
    // Only one rate is ever in play.
    expect(joiner).not.toContain("₦20,000");
  });
});
