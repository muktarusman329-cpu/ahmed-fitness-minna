import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const navigation = vi.hoisted(() => ({ refresh: vi.fn<() => void>() }));
const toast = vi.hoisted(() => ({ showToast: vi.fn<(...args: unknown[]) => void>() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: navigation.refresh, push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/components/ui/ToastProvider", () => ({
  useToast: () => ({ showToast: toast.showToast }),
}));

import { MemberMembershipPanel, renewalCancellationSummary } from "./MemberMembershipPanel";
import type { MemberMembershipData, MemberSubscriptionView } from "@/server/membership-service";

const SUCCEEDED = "AF-0123456789abcdef0123";
const PENDING = "AF-0987654321fedcba987654";
const DAY_MS = 86_400_000;

/** Dates are derived from now so the fixture stays inside its window whenever the suite runs. */
function isoOffsetBy(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function membershipData(
  payments: MemberMembershipData["payments"],
  subscriptions: MemberSubscriptionView[] = [],
  plans: MemberMembershipData["plans"] = [],
): MemberMembershipData {
  return {
    memberNumber: "AF-000123",
    plans,
    subscriptions,
    payments,
    pendingCheckout: null,
  };
}

function payment(reference: string, status: "pending" | "succeeded" | "failed"): MemberMembershipData["payments"][number] {
  return {
    reference,
    status,
    amountNaira: 25000,
    currency: "NGN",
    provider: "paystack",
    createdAt: "2026-03-12T14:00:00.000Z",
    paidAt: status === "pending" ? null : "2026-03-12T14:04:00.000Z",
    subscriptionId: "507f1f77bcf86cd799439011",
  };
}

function renderPanel(payments: MemberMembershipData["payments"]) {
  return renderToStaticMarkup(<MemberMembershipPanel initialData={membershipData(payments)} />);
}

function subscription(overrides: Partial<MemberSubscriptionView> = {}): MemberSubscriptionView {
  return {
    id: "507f1f77bcf86cd799439011",
    planName: "Monthly Plan",
    benefits: [],
    status: "active",
    amountNaira: 25000,
    currency: "NGN",
    startsAt: isoOffsetBy(-30),
    expiresAt: isoOffsetBy(30),
    activatedAt: isoOffsetBy(-30),
    cancellationEffectiveAt: null,
    cancelledAt: null,
    createdAt: isoOffsetBy(-30),
    renewedFromSubscriptionId: null,
    paymentReference: SUCCEEDED,
    ...overrides,
  };
}

function renderWithSubscription(overrides: Partial<MemberSubscriptionView> = {}): string {
  return renderToStaticMarkup(
    <MemberMembershipPanel initialData={membershipData([], [subscription(overrides)])} />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.fetch = vi.fn() as unknown as typeof fetch;
});

describe("member membership panel receipt links", () => {
  it("offers a receipt only for a verified payment", () => {
    const html = renderPanel([
      payment(SUCCEEDED, "succeeded"),
      payment(PENDING, "pending"),
      payment("AF-failed00000000000000", "failed"),
    ]);

    expect(html).toContain(`/membership/receipt/${SUCCEEDED}`);
    expect(html.match(/View receipt/g)).toHaveLength(1);
    expect(html).not.toContain(`/membership/receipt/${PENDING}`);
  });

  it("encodes the reference so a crafted one cannot escape the receipt route", () => {
    const html = renderPanel([payment('AF-x" onload="x', "succeeded")]);

    expect(html).toContain("/membership/receipt/AF-x%22%20onload%3D%22x");
    expect(html).not.toContain('onload="x"');
  });

  it("shows no receipt column action when there are no payments", () => {
    const html = renderPanel([]);

    expect(html).not.toContain("View receipt");
    expect(html).toContain("No payment records.");
  });
});

describe("member membership cancellation", () => {
  /**
   * The confirmation used to be a `window.confirm`, which a touch user could dismiss without
   * reading and which no document-level test could assert. It is now the shared `Dialog`, so
   * what cancellation means is part of the page before the member commits to it.
   */
  function heroMarkup(html: string): string {
    const hero = /<section class="member-membership-hero"[\s\S]*?<\/section>/.exec(html);
    expect(hero, "the membership hero is rendered").not.toBeNull();
    return hero![0];
  }

  it("offers the renewal action as a visible hero button and confirms through an in-page dialog", () => {
    const html = renderWithSubscription();
    const hero = heroMarkup(html);

    const action = /<button[^>]*>\s*Cancel renewal\s*<\/button>/.exec(hero);
    expect(action, "the renewal action renders as a real button, not hidden markup").not.toBeNull();
    expect(action![0]).toMatch(/class="btn btn--secondary/);

    expect(html).toContain('<dialog class="dialog"');
    expect(html).toContain("Cancel membership renewal?");
    expect(html).toContain("Keep my membership");
    expect(html).toContain("Memberships do not renew automatically");
    expect(html).toContain("<dt>Renewal</dt><dd>By purchase</dd>");
  });

  it("states what cancellation means before the member commits", () => {
    const summary = renewalCancellationSummary(subscription());

    expect(summary).toContain("Monthly Plan stops renewing");
    expect(summary).toContain("stays active until");
    expect(summary).toContain("payment history are kept");
  });

  it("offers no renewal action once the renewal is cancelled", () => {
    const html = renderWithSubscription({
      status: "cancelled",
      cancelledAt: isoOffsetBy(-2),
      cancellationEffectiveAt: isoOffsetBy(30),
    });

    expect(heroMarkup(html)).not.toContain("Cancel renewal");
    expect(html).toContain("Renewal is cancelled");
    expect(html).toContain("<dt>Renewal</dt><dd>Cancelled</dd>");
  });

  it("offers no renewal action for a membership that has already expired", () => {
    const html = renderWithSubscription({ status: "expired", expiresAt: isoOffsetBy(-5) });

    expect(heroMarkup(html)).not.toContain("Cancel renewal");
    expect(html).toContain("No current membership");
  });

  describe("the plan carried through from a public pricing card", () => {
    const plans = [
      {
        id: "64b000000000000000000001",
        name: "Daily Pass",
        description: "One day on the floor.",
        priceNaira: 1_000,
        duration: 1,
        durationUnit: "day",
        benefits: ["Gym floor access"],
      },
      {
        id: "64b000000000000000000002",
        name: "Monthly Plan",
        description: "A month of training.",
        priceNaira: 25_000,
        duration: 1,
        durationUnit: "month",
        benefits: [],
      },
    ] as MemberMembershipData["plans"];

    function renderWithPlans(chosenPlanId?: string) {
      return renderToStaticMarkup(
        <MemberMembershipPanel initialData={membershipData([], [], plans)} chosenPlanId={chosenPlanId} />,
      );
    }

    it("marks the chosen plan and leaves the others alone", () => {
      const html = renderWithPlans(plans[1].id);

      expect(html).toContain(`data-selected-plan="${plans[1].id}"`);
      expect(html).toContain("member-plan-card--chosen");
      expect(html).toContain("Chosen on the pricing page");
      expect((html.match(/data-selected-plan=/g) ?? []).length).toBe(1);
    });

    it("ignores a plan identifier that is not one of the published plans", () => {
      // The address bar is not a source of truth: an invented id must not select anything.
      const html = renderWithPlans("507f1f77bcf86cd799439099");

      expect(html).not.toContain("data-selected-plan");
      expect(html).not.toContain("member-plan-card--chosen");
      expect(html).not.toContain("Chosen on the pricing page");
    });

    it("renders the same catalogue when nobody arrived with a plan", () => {
      const html = renderWithPlans();

      expect(html).toContain("Daily Pass");
      expect(html).toContain("Monthly Plan");
      expect(html).not.toContain("data-selected-plan");
    });
  });
});