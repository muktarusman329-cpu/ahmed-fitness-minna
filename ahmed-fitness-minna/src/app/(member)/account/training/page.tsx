import { notFound } from "next/navigation";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { MemberTrainingPanel } from "@/components/training/MemberTrainingPanel";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";

export const dynamic = "force-dynamic";

export default async function MemberTrainingPage() {
  const actor = await requirePageRole("Member");
  const member = await getMemberProfileForActor(actor, actor.userId);
  if (!member) notFound();

  return (
    <>
      <MemberPageHeading
        title="My training"
        description="Your workout plans, scheduled sessions and measurable progress in one place."
      />
      <MemberTrainingPanel />
    </>
  );
}
