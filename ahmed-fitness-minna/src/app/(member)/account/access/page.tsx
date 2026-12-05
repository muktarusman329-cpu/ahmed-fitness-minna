import { notFound } from "next/navigation";
import { MemberAttendancePanel } from "@/components/attendance/MemberAttendancePanel";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { getMemberAttendanceHistory } from "@/server/attendance-service";

export const dynamic = "force-dynamic";

export default async function MemberAccessPage() {
  const actor = await requirePageRole("Member");
  const [member, attendanceHistory] = await Promise.all([
    getMemberProfileForActor(actor, actor.userId),
    getMemberAttendanceHistory(actor),
  ]);
  if (!member) notFound();

  return (
    <>
      <MemberPageHeading
        title="Gym access & attendance"
        description="Access your secure membership pass and review your recent gym visits."
      />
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
    </>
  );
}
