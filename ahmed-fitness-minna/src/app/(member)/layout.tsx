import type { ReactNode } from "react";
import { MemberWorkspaceShell } from "@/components/member/MemberWorkspaceShell";
import { getContent } from "@/server/content";
import { getMemberProfileForActor } from "@/server/member-management";
import { settleData } from "@/server/resilience";
import { requirePageRole } from "@/server/authz";

export default async function MemberWorkspaceLayout({ children }: { children: ReactNode }) {
  const actor = await requirePageRole("Member");
  const [content, memberResult] = await Promise.all([
    getContent(),
    settleData(getMemberProfileForActor(actor, actor.userId), "member workspace profile"),
  ]);
  const memberNumber =
    memberResult.ok && memberResult.value?.memberNumber
      ? memberResult.value.memberNumber
      : "Pending";

  return (
    <MemberWorkspaceShell brand={content.brand} actor={actor} memberNumber={memberNumber}>
      {children}
    </MemberWorkspaceShell>
  );
}
