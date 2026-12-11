import { NextResponse } from "next/server";
import { paymentReferenceSchema } from "@/config/membership-schema";
import { requireApiRole } from "@/server/authz";
import { getContent } from "@/server/content";
import { prepareReceiptLogos } from "@/server/brand-logo";
import { resolveMemberReceipt } from "@/server/payment-receipts";
import { buildPaymentReceiptPdf } from "@/server/receipt-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;

  const { reference } = await context.params;
  const parsed = paymentReferenceSchema.safeParse({ reference });
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Unknown payment reference." }, { status: 404 });
  }

  try {
    const resolved = await resolveMemberReceipt(authorization.actor, parsed.data.reference);
    if (resolved.state === "unverified") {
      return NextResponse.json(
        {
          ok: false,
          message:
            resolved.paymentStatus === "pending"
              ? "Your receipt is available once the payment provider confirms settlement."
              : "This payment was not completed, so there is no receipt.",
        },
        { status: 409 },
      );
    }
    if (resolved.state === "unavailable") {
      return NextResponse.json({ ok: false, message: "Unknown payment reference." }, { status: 404 });
    }

    const content = await getContent();
    const contactLine = [content.contact.address, content.contact.phone, content.contact.email]
      .map((value) => value?.trim())
      .filter(Boolean)
      .join(" | ");
    const logos = await prepareReceiptLogos({
      header: content.brand.logo?.src ?? null,
      watermark: content.brand.logoOnLight?.src ?? null,
    });
    const pdf = buildPaymentReceiptPdf(resolved.receipt, {
      gymName: content.brand.name,
      tagline: content.brand.tagline,
      contactLine,
      logos,
    });

    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${resolved.receipt.receiptNumber}.pdf"`,
        "Content-Length": String(pdf.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      "Membership receipt could not be generated:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Your receipt could not be generated. Try again shortly." },
      { status: 503 },
    );
  }
}