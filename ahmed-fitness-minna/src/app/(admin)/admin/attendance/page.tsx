import { redirect } from "next/navigation";
import { AttendanceWorkspacePanel } from "@/components/attendance/AttendanceWorkspacePanel";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { hasPermission } from "@/lib/authorization";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getAttendanceDirectory } from "@/server/attendance-service";

export const dynamic = "force-dynamic";

export default async function AdminAttendancePage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "attendance:verify")) redirect("/admin");
  const [content, attendance] = await Promise.all([
    getContent(),
    getAttendanceDirectory(actor, { page: 1, pageSize: 25 }),
  ]);

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Attendance records"
      description="Review successful, server-verified member check-ins."
    >
      <AttendanceWorkspacePanel initialData={attendance} canCheckIn={false} />
    </DashboardShell>
  );
}
