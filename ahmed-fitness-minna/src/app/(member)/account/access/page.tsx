import { notFound } from "next/navigation";
import { MemberAttendancePanel } from "@/components/attendance/MemberAttendancePanel";
import { MemberWorkspaceShell } from "@/components/member/MemberWorkspaceShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { getMemberAttendanceHistory } from "@/server/attendance-service";

export const dynamic = "force-dynamic";

export default async function MemberAccessPage() {
  const actor = await requirePageRole("Member");
  const [content, member, attendanceHistory] = await Promise.all([
    getContent(),
    getMemberProfileForActor(actor, actor.userId),
    getMemberAttendanceHistory(actor),
  ]);
  if (!member) notFound();

  return (
    <MemberWorkspaceShell
      brand={content.brand}
      actor={actor}
      memberNumber={member.memberNumber ?? "Pending"}
      title="Gym access & attendance"
      description="Access your secure membership pass and review your recent gym visits."
    >
      <div className="member-detail-page">
        <section className="member-detail-intro">
          <div>
            <p className="member-kicker">YOUR GYM ACCESS</p>
            <h2>Membership pass</h2>
            <p>Your pass is generated and verified through the gym’s secure attendance service.</p>
          </div>
        </section>
        <MemberAttendancePanel initialHistory={attendanceHistory} />
      </div>
    </MemberWorkspaceShell>
  );
}
