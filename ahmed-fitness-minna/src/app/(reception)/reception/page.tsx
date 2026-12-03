import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { AttendanceWorkspacePanel } from "@/components/attendance/AttendanceWorkspacePanel";
import { getContent } from "@/server/content";
import { requirePagePermission } from "@/server/authz";
import { getAttendanceDirectory } from "@/server/attendance-service";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const actor = await requirePagePermission("attendance:verify");
  if (!["Owner", "Administrator", "Reception"].includes(actor.role)) {
    redirect("/dashboard");
  }
  const [content, attendance] = await Promise.all([
    getContent(),
    getAttendanceDirectory(actor, { page: 1, pageSize: 25 }),
  ]);

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Entrance workspace"
      description="Verify member access and review recorded gym check-ins."
    >
      <AttendanceWorkspacePanel initialData={attendance} canCheckIn />
    </DashboardShell>
  );
}
