import { redirect } from "next/navigation";
import { AttendanceWorkspacePanel } from "@/components/attendance/AttendanceWorkspacePanel";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { hasPermission } from "@/lib/authorization";
import { requirePageRole } from "@/server/authz";
import { getAttendanceDirectory } from "@/server/attendance-service";

export const dynamic = "force-dynamic";

export default async function AdminAttendancePage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "attendance:verify")) redirect("/admin");
  const attendance = await getAttendanceDirectory(actor, { page: 1, pageSize: 25 });

  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Attendance records"
        description="Only server-verified check-ins appear here."
      />
      <AttendanceWorkspacePanel initialData={attendance} canCheckIn={false} recordsHeading={false} />
    </>
  );
}
