import { redirect } from "next/navigation";
import { AttendanceWorkspacePanel } from "@/components/attendance/AttendanceWorkspacePanel";
import { requirePagePermission } from "@/server/authz";
import { getAttendanceDirectory } from "@/server/attendance-service";
import { getContent } from "@/server/content";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const actor = await requirePagePermission("attendance:verify");
  if (!["Owner", "Administrator", "Reception"].includes(actor.role)) {
    redirect("/dashboard");
  }
  const [attendance, content] = await Promise.all([
    getAttendanceDirectory(actor, { page: 1, pageSize: 25 }),
    getContent(),
  ]);

  return (
    <>
      <section className="reception-desk__intro" aria-labelledby="reception-title">
        <div>
          <p className="role-kicker">{content.brand.shortName} · {actor.role} desk</p>
          <h1 id="reception-title">Member check-in</h1>
          <p>
            Hold each member’s digital pass up to the scanner, once. The gym’s records decide whether
            they may enter.
          </p>
        </div>
        <span className="reception-desk__rule" aria-hidden="true" />
      </section>
      <AttendanceWorkspacePanel initialData={attendance} canCheckIn compact />
    </>
  );
}
