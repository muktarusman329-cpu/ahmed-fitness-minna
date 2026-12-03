import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { TrainerManagementPanel } from "@/components/admin/TrainerManagementPanel";
import { hasPermission } from "@/lib/authorization";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getTrainerDirectory } from "@/server/trainer-management";

export default async function AdminTrainersPage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "trainers:read")) redirect("/admin");
  const [content, trainers] = await Promise.all([
    getContent(),
    getTrainerDirectory(actor, ""),
  ]);

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Trainer management"
      description="Maintain authenticated trainer profiles, professional information and member assignments."
    >
      <TrainerManagementPanel
        trainers={trainers}
        canManageProfiles={hasPermission(actor, "trainers:write")}
        canManageAssignments={hasPermission(actor, "assignments:manage") && hasPermission(actor, "members:read")}
      />
      <section className="people-card">
        <p className="dashboard-empty__index">TRAINING WORKSPACE</p>
        <h2>Training schedule and progress tools are not active yet.</h2>
        <p>Trainer availability is stored on the profile. No sessions, workouts or progress records are fabricated.</p>
      </section>
    </DashboardShell>
  );
}
