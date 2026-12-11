import { beforeEach, describe, expect, it, vi } from "vitest";

const authz = vi.hoisted(() => ({ requirePageRole: vi.fn<(...args: unknown[]) => Promise<unknown>>() }));
const content = vi.hoisted(() => ({ getContent: vi.fn<(...args: unknown[]) => Promise<unknown>>() }));
const receipts = vi.hoisted(() => ({ resolveMemberReceipt: vi.fn<(...args: unknown[]) => Promise<unknown>>() }));

vi.mock("@/server/authz", () => ({ requirePageRole: authz.requirePageRole }));
vi.mock("@/server/content", () => ({ getContent: content.getContent }));
vi.mock("@/server/payment-receipts", () => ({ resolveMemberReceipt: receipts.resolveMemberReceipt }));

import { renderPage } from "@/test/render-page";
import MemberReceiptPage from "./page";

const actor = {
  userId: "member-self",
  name: "Self Member",
  email: "self@example.com",
  role: "Member" as const,
  permissions: [],
  twoFactorEnabled: true,
};

const REFERENCE = "AF-0123456789abcdef0123";

const readyReceipt = {
  receiptNumber: "AF-RCP-1A2B3C4D5E6F",
  paymentReference: REFERENCE,
  providerTransactionId: "9876543210",
  customerName: "Self Member",
  customerEmail: "self@example.com",
  memberNumber: "AF-000123",
  planName: "Monthly Plan",
  amountNaira: 25000,
  currency: "NGN",
  transactionDate: "2026-03-12T14:04:00.000Z",
  paidAt: "2026-03-12T14:04:00.000Z",
  verifiedAt: "2026-03-12T14:06:00.000Z",
  membershipStartsAt: "2026-03-12T00:00:00.000Z",
  membershipExpiresAt: "2026-04-12T00:00:00.000Z",
  subscriptionStatus: "active" as const,
};

function params(reference = REFERENCE) {
  return { params: Promise.resolve({ reference }) };
}

beforeEach(() => {
  vi.clearAllMocks();
  authz.requirePageRole.mockResolvedValue(actor);
  content.getContent.mockResolvedValue({
    brand: { name: "LAMAR FITNESS", tagline: "Strength for every member" },
    contact: { address: "Lagos", phone: "+234 000 000 0000", email: "hello@example.com" },
  });
});

describe("member receipt page", () => {
  it("renders the verified receipt with download and print actions", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({ state: "ready", receipt: readyReceipt });

    const html = await renderPage(await MemberReceiptPage(params()));

    expect(html).toContain("AF-RCP-1A2B3C4D5E6F");
    expect(html).toContain("Self Member");
    expect(html).toContain("Monthly Plan");
    expect(html).toContain("Download PDF");
    expect(html).toContain("Print receipt");
    expect(html).toContain(`/api/member/membership/receipt/${REFERENCE}`);
  });

  it("offers the PDF as an attachment so the browser saves instead of navigating", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({ state: "ready", receipt: readyReceipt });

    const html = await renderPage(await MemberReceiptPage(params()));

    expect(html).toContain('download="AF-RCP-1A2B3C4D5E6F.pdf"');
  });

  it("carries the brand mark into the on-screen and printed receipt", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({ state: "ready", receipt: readyReceipt });
    content.getContent.mockResolvedValue({
      brand: {
        name: "LAMAR FITNESS",
        tagline: "Strength for every member",
        logo: { src: "/content/logo-full.png", alt: "LAMAR FITNESS on dark", width: 1916, height: 474 },
        logoOnLight: {
          src: "/content/brand/lamar-logo-dark.png",
          alt: "LAMAR FITNESS",
          width: 1952,
          height: 490,
        },
      },
      contact: { address: "Lagos", phone: "+234 000 000 0000", email: "hello@example.com" },
    });

    const html = await renderPage(await MemberReceiptPage(params()));

    // White paper needs the dark mark, which is the one the light-surface field holds.
    const logoTag = /<img[^>]*class="member-receipt__logo"[^>]*>/.exec(html)?.[0] ?? "";
    const watermarkTag = /<img[^>]*class="member-receipt__watermark"[^>]*>/.exec(html)?.[0] ?? "";
    expect(logoTag).toContain("lamar-logo-dark.png");
    expect(watermarkTag).toContain("lamar-logo-dark.png");
    expect(logoTag).toContain('alt=""');
    // The print button captures the DOM as it stands, so neither mark may wait on a lazy load.
    expect(logoTag).not.toContain('loading="lazy"');
    expect(watermarkTag).not.toContain('loading="lazy"');
    expect(html).toContain("LAMAR FITNESS");
  });

  it("still prints a clean receipt when no brand mark is configured", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({ state: "ready", receipt: readyReceipt });

    const html = await renderPage(await MemberReceiptPage(params()));

    expect(html).not.toContain("member-receipt__logo");
    expect(html).not.toContain("member-receipt__watermark");
    expect(html).toContain("AF-RCP-1A2B3C4D5E6F");
  });

  it("explains that a pending payment has no receipt yet", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({
      state: "unverified",
      paymentStatus: "pending",
      paymentReference: REFERENCE,
    });

    const html = await renderPage(await MemberReceiptPage(params()));

    expect(html).toContain("No receipt is available.");
    expect(html).toContain("confirms settlement");
    expect(html).not.toContain("Download PDF");
  });

  it("explains that a failed payment has no receipt", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({
      state: "unverified",
      paymentStatus: "failed",
      paymentReference: REFERENCE,
    });

    const html = await renderPage(await MemberReceiptPage(params()));

    expect(html).toContain("was not completed");
    expect(html).not.toContain("Download PDF");
  });

  it("shows the same generic message for a missing or foreign reference", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({
      state: "unavailable",
      paymentReference: REFERENCE,
    });

    const html = await renderPage(await MemberReceiptPage(params()));

    expect(html).toContain("could not find a verified payment");
    expect(html).not.toContain("Download PDF");
  });

  it("never resolves a receipt for a malformed reference", async () => {
    const html = await renderPage(await MemberReceiptPage(params("../../etc/passwd")));

    expect(receipts.resolveMemberReceipt).not.toHaveBeenCalled();
    expect(html).toContain("No receipt is available.");
    expect(html).toContain("Back to membership");
  });
});