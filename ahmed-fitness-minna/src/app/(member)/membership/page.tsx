import { MemberMembershipPanel } from "@/components/membership/MemberMembershipPanel";
import { MemberWorkspaceShell } from "@/components/member/MemberWorkspaceShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getMemberMembershipData } from "@/server/membership-service";

export const dynamic = "force-dynamic";

export default async function MemberMembershipPage() {
  const actor = await requirePageRole("Member");
  const [content, membership] = await Promise.all([
    getContent(),
    getMemberMembershipData(actor),
  ]);
  return (
    <MemberWorkspaceShell
      brand={content.brand}
      actor={actor}
      memberNumber={membership.memberNumber ?? "Pending"}
      title="Your membership"
      description="View published plans, verified membership periods and your payment history."
    >
      <MemberMembershipPanel initialData={membership} />
    </MemberWorkspaceShell>
  );
}
