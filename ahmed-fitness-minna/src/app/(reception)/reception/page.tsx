import { redirect } from "next/navigation";
import { AttendanceWorkspacePanel } from "@/components/attendance/AttendanceWorkspacePanel";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePagePermission } from "@/server/authz";
import { getAttendanceDirectory } from "@/server/attendance-service";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const actor = await requirePagePermission("attendance:verify");
  if (!["Owner", "Administrator", "Reception"].includes(actor.role)) {
    redirect("/dashboard");
  }
  const attendance = await getAttendanceDirectory(actor, { page: 1, pageSize: 25 });

  return (
    <>
      <RolePageHeading
        kicker="ENTRANCE WORKSPACE"
        className="reception-shell__heading"
        title="Entrance desk"
        description="Verify membership access and review today’s recorded check-ins."
      />
      <AttendanceWorkspacePanel initialData={attendance} canCheckIn />
    </>
  );
}
