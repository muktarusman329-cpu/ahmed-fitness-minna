"use client";

import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DownloadIcon, PrinterIcon } from "@/components/ui/Icons";

type Props = { reference: string; receiptNumber: string };

export function ReceiptActions({ reference, receiptNumber }: Props) {
  return (
    <div className="member-receipt__actions">
      <Button icon={<PrinterIcon size="control" />} onClick={() => window.print()}>
        Print receipt
      </Button>
      <ButtonLink
        href={`/api/member/membership/receipt/${encodeURIComponent(reference)}`}
        variant="secondary"
        download={`${receiptNumber}.pdf`}
        icon={<DownloadIcon size="control" />}
      >
        Download PDF
      </ButtonLink>
    </div>
  );
}