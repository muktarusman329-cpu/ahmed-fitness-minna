import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const authz = vi.hoisted(() => ({
  requireApiRole: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));
const receipts = vi.hoisted(() => ({
  resolveMemberReceipt: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));
const pdf = vi.hoisted(() => ({
  buildPaymentReceiptPdf: vi.fn<(...args: unknown[]) => Buffer>(),
}));
const content = vi.hoisted(() => ({
  getContent: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock("@/server/authz", () => ({
  requireApiRole: authz.requireApiRole,
}));
vi.mock("@/server/payment-receipts", () => ({
  resolveMemberReceipt: receipts.resolveMemberReceipt,
}));
vi.mock("@/server/receipt-pdf", () => ({
  buildPaymentReceiptPdf: pdf.buildPaymentReceiptPdf,
}));
vi.mock("@/server/content", () => ({
  getContent: content.getContent,
}));

import { GET as receiptGet } from "./route";

const actor = {
  userId: "member-self",
  name: "Self Member",
  email: "self@example.com",
  role: "Member" as const,
  permissions: [],
  twoFactorEnabled: true,
};

const REFERENCE = "AF-0123456789abcdef0123";
const RECEIPT_NUMBER = "AF-RCP-1A2B3C4D5E6F";

const readyReceipt = {
  receiptNumber: RECEIPT_NUMBER,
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

function context(reference = REFERENCE) {
  return { params: Promise.resolve({ reference }) };
}

function receiptRequest(reference = REFERENCE) {
  return new Request(`http://localhost/api/member/membership/receipt/${reference}`);
}

function unauthorized() {
  return NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401 });
}
function forbidden() {
  return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
}

function resetDefaults() {
  authz.requireApiRole.mockReset().mockResolvedValue({ actor });
  receipts.resolveMemberReceipt.mockReset();
  pdf.buildPaymentReceiptPdf.mockReset().mockReturnValue(Buffer.from("%PDF-1.4 fake"));
  content.getContent.mockReset().mockResolvedValue({
    brand: { name: "LAMAR FITNESS", tagline: "Membership payment receipt" },
    contact: { address: "Lagos", phone: "+234 000 000 0000", email: "hello@example.com" },
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
}

beforeEach(() => {
  vi.clearAllMocks();
  resetDefaults();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("receipt route protection", () => {
  it("rejects a signed-out caller before resolving any receipt", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await receiptGet(receiptRequest(), context());

    expect(response.status).toBe(401);
    expect(receipts.resolveMemberReceipt).not.toHaveBeenCalled();
    expect(pdf.buildPaymentReceiptPdf).not.toHaveBeenCalled();
  });

  it("rejects a caller with the wrong role", async () => {
    authz.requireApiRole.mockResolvedValue({ response: forbidden() });

    const response = await receiptGet(receiptRequest(), context());

    expect(response.status).toBe(403);
    expect(receipts.resolveMemberReceipt).not.toHaveBeenCalled();
  });

  it("treats a suspended member as unauthenticated (401)", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await receiptGet(receiptRequest(), context());

    expect(response.status).toBe(401);
    expect(receipts.resolveMemberReceipt).not.toHaveBeenCalled();
  });

  it("resolves the receipt for the authenticated member only", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({ state: "ready", receipt: readyReceipt });

    const response = await receiptGet(receiptRequest(), context());

    expect(response.status).toBe(200);
    expect(receipts.resolveMemberReceipt).toHaveBeenCalledTimes(1);
    expect(receipts.resolveMemberReceipt).toHaveBeenCalledWith(actor, REFERENCE);
  });
});

describe("receipt route responses", () => {
  it("returns a PDF attachment named after the receipt number", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({ state: "ready", receipt: readyReceipt });

    const response = await receiptGet(receiptRequest(), context());

    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="${RECEIPT_NUMBER}.pdf"`,
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toContain("%PDF-1.4");
  });

  it("returns 409 without a PDF for an unverified payment", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({
      state: "unverified",
      paymentStatus: "pending",
      paymentReference: REFERENCE,
    });

    const response = await receiptGet(receiptRequest(), context());
    const payload = await response.json();

    expect(response.status).toBe(409);
    expect(payload.message).toContain("confirms settlement");
    expect(pdf.buildPaymentReceiptPdf).not.toHaveBeenCalled();
  });

  it("reports a failed payment differently from a pending one", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({
      state: "unverified",
      paymentStatus: "failed",
      paymentReference: REFERENCE,
    });

    const response = await receiptGet(receiptRequest(), context());

    expect(response.status).toBe(409);
    expect((await response.json()).message).toContain("not completed");
    expect(pdf.buildPaymentReceiptPdf).not.toHaveBeenCalled();
  });

  it("returns 404 for a reference belonging to nobody, without saying why", async () => {
    receipts.resolveMemberReceipt.mockResolvedValue({
      state: "unavailable",
      paymentReference: REFERENCE,
    });

    const response = await receiptGet(receiptRequest(), context());

    expect(response.status).toBe(404);
    expect((await response.json()).message).toBe("Unknown payment reference.");
    expect(pdf.buildPaymentReceiptPdf).not.toHaveBeenCalled();
  });

  it("returns 404 for a malformed reference before touching the database", async () => {
    const malformed = "../../etc/passwd";

    const response = await receiptGet(receiptRequest(malformed), context(malformed));

    expect(response.status).toBe(404);
    expect(receipts.resolveMemberReceipt).not.toHaveBeenCalled();
  });

  it("returns 503 and logs no receipt data when generation fails", async () => {
    receipts.resolveMemberReceipt.mockRejectedValue(new Error("database unavailable"));

    const response = await receiptGet(receiptRequest(), context());

    expect(response.status).toBe(503);
    // Only the error name is logged, so a failed receipt never leaks member details.
    expect(console.error).toHaveBeenCalledWith(
      "Membership receipt could not be generated:",
      "Error",
    );
    expect(pdf.buildPaymentReceiptPdf).not.toHaveBeenCalled();
  });
});