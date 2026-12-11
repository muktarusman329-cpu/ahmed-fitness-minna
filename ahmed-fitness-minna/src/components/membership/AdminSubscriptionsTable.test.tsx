import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const navigation = vi.hoisted(() => ({ refresh: vi.fn<() => void>() }));
const toast = vi.hoisted(() => ({ showToast: vi.fn<(...args: unknown[]) => void>() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: navigation.refresh, push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/components/ui/ToastProvider", () => ({
  useToast: () => ({ showToast: toast.showToast }),
}));

import { AdminSubscriptionsTable, cancellationSummary } from "./AdminSubscriptionsTable";
import type { AdminSubscriptionView } from "@/server/membership-service";

const DAY_MS = 86_400_000;

function isoOffsetBy(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function subscription(overrides: Partial<AdminSubscriptionView> = {}): AdminSubscriptionView {
  return {
    id: "507f1f77bcf86cd799439011",
    memberUserId: "507f1f77bcf86cd799439012",
    memberName: "Ada Okafor",
    memberNumber: "AF-000123",
    memberEmail: "ada@example.com",
    planName: "Monthly Plan",
    amountNaira: 25000,
    currency: "NGN",
    status: "active",
    startsAt: isoOffsetBy(-10),
    expiresAt: isoOffsetBy(20),
    activatedAt: isoOffsetBy(-10),
    cancelledAt: null,
    cancellationEffectiveAt: null,
    createdAt: isoOffsetBy(-10),
    paymentReference: "AF-0123456789abcdef0123",
    renewedFromSubscriptionId: null,
    ...overrides,
  };
}

function renderTable(subscriptions: AdminSubscriptionView[]): string {
  return renderToStaticMarkup(<AdminSubscriptionsTable subscriptions={subscriptions} />);
}

/** The action cell each row renders. A bare wrapper means nothing hides the actions. */
function rowActions(markup: string): string[] {
  return markup.match(/<div class="membership-row-actions">[\s\S]*?<\/div>/g) ?? [];
}

describe("admin subscription cancellation copy", () => {
  it("names the member, the plan and the paid-through date before cancelling", () => {
    const summary = cancellationSummary(subscription());

    expect(summary).toContain("Ada Okafor");
    expect(summary).toContain("Monthly Plan");
    expect(summary).toContain("will stop renewing");
    expect(summary).toContain("Paid access runs until");
    expect(summary).toContain("payment history are kept");
  });

  it("does not invent an expiry date the record does not have", () => {
    const summary = cancellationSummary(subscription({ expiresAt: null }));

    expect(summary).toContain("its recorded expiry date");
    expect(summary).not.toContain("Invalid Date");
    expect(summary).not.toContain("null");
  });
});

describe("admin subscription row actions", () => {
  it("renders the actions of an active subscription without any hover-only wrapper", () => {
    const actions = rowActions(renderTable([subscription()]));

    expect(actions).toHaveLength(1);
    // A bare wrapper: nothing hides these actions or defers them behind a hover.
    expect(actions[0].startsWith('<div class="membership-row-actions">')).toBe(true);
    expect(actions[0]).not.toContain("style=");
    expect(actions[0]).not.toMatch(/\shidden/);
    expect(actions[0]).toContain(">Suspend<");
    expect(actions[0]).toContain(">Cancel<");
    expect(actions[0]).not.toContain(">Reactivate<");
  });

  it("offers only reactivation for a suspended subscription", () => {
    const actions = rowActions(renderTable([subscription({ status: "suspended" })]));

    expect(actions[0]).toContain(">Reactivate<");
    expect(actions[0]).not.toContain(">Suspend<");
    expect(actions[0]).not.toContain(">Cancel<");
  });

  it("offers no action for a subscription that has already ended", () => {
    for (const status of ["expired", "cancelled", "failed"] as const) {
      const actions = rowActions(renderTable([subscription({ status })]));

      expect(actions, status).toHaveLength(1);
      expect(actions[0], status).not.toContain(">Suspend<");
      expect(actions[0], status).not.toContain(">Cancel<");
      expect(actions[0], status).not.toContain(">Reactivate<");
    }
  });

  it("confirms cancellation through an in-page dialog rather than a native prompt", () => {
    const html = renderTable([subscription()]);

    expect(html).toContain('<dialog class="dialog"');
    expect(html).toContain("Cancel this membership?");
    expect(html).toContain("Keep subscription");
    expect(html).toContain("Cancel membership");
  });
});