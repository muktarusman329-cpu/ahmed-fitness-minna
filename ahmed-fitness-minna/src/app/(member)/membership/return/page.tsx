import { PaymentReturnStatus } from "@/components/membership/PaymentReturnStatus";
import { MemberWorkspaceShell } from "@/components/member/MemberWorkspaceShell";
import { paymentReferenceSchema } from "@/config/membership-schema";
import { getContent } from "@/server/content";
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
  const [content, membership] = await Promise.all([
    getContent(),
    getMemberMembershipData(actor),
  ]);
  return (
    <MemberWorkspaceShell
      brand={content.brand}
      actor={actor}
      memberNumber={membership.memberNumber ?? "Pending"}
      title="Payment result"
      description="Membership access changes only after secure server-side verification."
    >
      <PaymentReturnStatus reference={parsed.success ? parsed.data.reference : null} />
    </MemberWorkspaceShell>
  );
}
