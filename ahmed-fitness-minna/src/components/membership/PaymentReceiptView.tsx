import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { ReceiptActions } from "@/components/membership/ReceiptActions";
import type { ImageAsset } from "@/config/schema";
import type { PaymentReceipt } from "@/server/payment-receipts";

/**
 * Brand mark for the on-screen and printed receipt. The downloaded PDF embeds its own copies
 * server-side, so this only affects the browser view and the print output. The slots mirror
 * `ReceiptLogos` in the PDF writer; the caller fills both with the same artwork because the receipt
 * surface is white, which is what `brand.logoOnLight` is drawn for.
 */
export type ReceiptViewBranding = {
  header: ImageAsset;
  watermark: ImageAsset;
};

type Props = {
  receipt: PaymentReceipt;
  gymName: string;
  tagline: string;
  contactLine: string;
  branding?: ReceiptViewBranding | null;
};

const amountFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const dateTimeFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});
const dateFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "long",
  timeZone: "Africa/Lagos",
});

function formatDateTime(value: string | null): string {
  return value ? dateTimeFormatter.format(new Date(value)) : "Not recorded";
}

function formatDate(value: string | null): string {
  return value ? dateFormatter.format(new Date(value)) : "Not recorded";
}

function statusLabel(status: PaymentReceipt["subscriptionStatus"]): string {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Not recorded";
}

export function PaymentReceiptView({ receipt, gymName, tagline, contactLine, branding }: Props) {
  return (
    <article className="member-receipt" aria-labelledby="receipt-title">
      {branding ? (
        <Image
          className="member-receipt__watermark"
          src={branding.watermark.src}
          width={branding.watermark.width}
          height={branding.watermark.height}
          sizes="(max-width: 700px) 78vw, 420px"
          // Eager, not the lazy default: `window.print()` paints whatever is in the DOM at that
          // moment, so a watermark still queued behind the viewport would print as a blank sheet.
          loading="eager"
          alt=""
        />
      ) : null}
      <header className="member-receipt__head">
        <div>
          {branding ? (
            // Decorative: the gym name is spelled out in text directly beneath, so an alt here would
            // announce the brand twice to a screen reader. Matches how the site header renders it.
            <Image
              className="member-receipt__logo"
              src={branding.header.src}
              width={branding.header.width}
              height={branding.header.height}
              sizes="(max-width: 400px) 45vw, 180px"
              loading="eager"
              alt=""
            />
          ) : null}
          <p className="member-kicker">PAYMENT RECEIPT</p>
          <h2 id="receipt-title">{receipt.receiptNumber}</h2>
          <p className="member-receipt__gym">{gymName}</p>
          {tagline ? <p className="member-receipt__tagline">{tagline}</p> : null}
        </div>
        <Badge tone="success">Paid</Badge>
      </header>

      <p className="member-receipt__amount">
        <strong>{amountFormatter.format(receipt.amountNaira)}</strong>
        <span>{receipt.planName}</span>
      </p>

      <dl className="member-receipt__facts">
        <div>
          <dt>Billed to</dt>
          <dd>{receipt.customerName}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{receipt.customerEmail}</dd>
        </div>
        {receipt.memberNumber ? (
          <div>
            <dt>Member number</dt>
            <dd>{receipt.memberNumber}</dd>
          </div>
        ) : null}
        <div>
          <dt>Currency</dt>
          <dd>{receipt.currency}</dd>
        </div>
        <div>
          <dt>Payment reference</dt>
          <dd>
            <span className="member-reference">{receipt.paymentReference}</span>
          </dd>
        </div>
        <div>
          <dt>Provider transaction</dt>
          <dd>{receipt.providerTransactionId ?? "Not recorded"}</dd>
        </div>
        <div>
          <dt>Transaction date</dt>
          <dd>{formatDateTime(receipt.transactionDate)}</dd>
        </div>
        <div>
          <dt>Settlement confirmed</dt>
          <dd>{formatDateTime(receipt.verifiedAt)}</dd>
        </div>
        <div>
          <dt>Membership starts</dt>
          <dd>{formatDate(receipt.membershipStartsAt)}</dd>
        </div>
        <div>
          <dt>Membership expires</dt>
          <dd>{formatDate(receipt.membershipExpiresAt)}</dd>
        </div>
        <div>
          <dt>Subscription status</dt>
          <dd>{statusLabel(receipt.subscriptionStatus)}</dd>
        </div>
      </dl>

      <p className="member-receipt__note">
        This receipt was issued after the payment provider confirmed settlement of the transaction
        above. Membership access follows the recorded period. Keep it for your records.
      </p>
      {contactLine ? <p className="member-receipt__contact">{contactLine}</p> : null}

      <ReceiptActions reference={receipt.paymentReference} receiptNumber={receipt.receiptNumber} />
    </article>
  );
}