import { ButtonLink } from "@/components/ui/ButtonLink";
import { DocumentIcon } from "@/components/ui/Icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { PaymentReceiptView } from "@/components/membership/PaymentReceiptView";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { paymentReferenceSchema } from "@/config/membership-schema";
import { requirePageRole } from "@/server/authz";
import { getContent } from "@/server/content";
import { resolveMemberReceipt } from "@/server/payment-receipts";

export const dynamic = "force-dynamic";

export default async function MemberReceiptPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const actor = await requirePageRole("Member");
  const { reference } = await params;
  const parsed = paymentReferenceSchema.safeParse({ reference });
  const resolved = parsed.success ? await resolveMemberReceipt(actor, parsed.data.reference) : null;

  if (resolved?.state !== "ready") {
    const explanation =
      resolved?.state === "unverified"
        ? resolved.paymentStatus === "pending"
          ? "Your receipt appears here once the payment provider confirms settlement."
          : "This payment was not completed, so there is no receipt to show."
        : "We could not find a verified payment for this reference.";
    return (
      <>
        <MemberPageHeading
          title="Payment receipt"
          description="Receipts are issued from transactions the server has already verified."
        />
        <section className="member-portal-panel">
          <EmptyState
            variant="inset"
            headingLevel={3}
            icon={<DocumentIcon size="display" />}
            title="No receipt is available."
            body={explanation}
            action={
              <ButtonLink href="/membership" variant="secondary">
                Back to membership
              </ButtonLink>
            }
          />
        </section>
      </>
    );
  }

  const content = await getContent();
  const contactLine = [content.contact.address, content.contact.phone, content.contact.email]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(" · ");
  // The receipt surface is white, so the dark mark is the readable one; the PDF header inverts that
  // choice because it prints the mark onto an ink band.
  const mark = content.brand.logoOnLight ?? content.brand.logo;
  const branding = mark ? { header: mark, watermark: mark } : null;

  return (
    <>
      <MemberPageHeading
        title="Payment receipt"
        description="A record of one verified membership payment."
      />
      <section className="member-portal-panel">
        <PaymentReceiptView
          receipt={resolved.receipt}
          gymName={content.brand.name}
          tagline={content.brand.tagline}
          contactLine={contactLine}
          branding={branding}
        />
      </section>
    </>
  );
}