import { PaymentReturnStatus } from "@/components/membership/PaymentReturnStatus";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { paymentReferenceSchema } from "@/config/membership-schema";
import { requirePageRole } from "@/server/authz";
import { getMemberMembershipData } from "@/server/membership-service";

export const dynamic = "force-dynamic";

export default async function MembershipReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[]; trxref?: string | string[] }>;
}) {
  const actor = await requirePageRole("Member");
  const params = await searchParams;
  const referenceParam = params.reference ?? params.trxref;
  const rawReference = Array.isArray(referenceParam) ? referenceParam[0] : referenceParam;
  const parsed = paymentReferenceSchema.safeParse({ reference: rawReference });
  await getMemberMembershipData(actor);
  return (
    <>
      <MemberPageHeading
        title="Payment result"
        description="Membership access changes only after secure server-side verification."
      />
      <PaymentReturnStatus reference={parsed.success ? parsed.data.reference : null} />
    </>
  );
}
