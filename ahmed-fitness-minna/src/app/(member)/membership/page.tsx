import { MemberMembershipPanel } from "@/components/membership/MemberMembershipPanel";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getMemberMembershipData } from "@/server/membership-service";

export const dynamic = "force-dynamic";

type MemberMembershipPageProps = {
  searchParams: Promise<{ plan?: string | string[] }>;
};

export default async function MemberMembershipPage({
  searchParams,
}: MemberMembershipPageProps) {
  const [actor, params] = await Promise.all([
    requirePageRole("Member"),
    searchParams,
  ]);
  const membership = await getMemberMembershipData(actor);
  return (
    <>
      <MemberPageHeading
        title="Your membership"
        description="View published plans, verified membership periods and your payment history."
      />
      <MemberMembershipPanel
        initialData={membership}
        chosenPlanId={Array.isArray(params.plan) ? params.plan[0] : params.plan}
      />
    </>
  );
}
