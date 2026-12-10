import { MemberMembershipPanel } from "@/components/membership/MemberMembershipPanel";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getMemberMembershipData } from "@/server/membership-service";

export const dynamic = "force-dynamic";

export default async function MemberMembershipPage() {
  const actor = await requirePageRole("Member");
  const membership = await getMemberMembershipData(actor);
  return (
    <>
      <MemberPageHeading
        title="Your membership"
        description="View published plans, verified membership periods and your payment history."
      />
      <MemberMembershipPanel initialData={membership} />
    </>
  );
}
