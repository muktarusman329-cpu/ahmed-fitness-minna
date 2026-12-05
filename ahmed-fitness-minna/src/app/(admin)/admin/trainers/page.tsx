import { redirect } from "next/navigation";
import { TrainerManagementPanel } from "@/components/admin/TrainerManagementPanel";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { hasPermission } from "@/lib/authorization";
import { requirePageRole } from "@/server/authz";
import { getTrainerDirectory } from "@/server/trainer-management";

export default async function AdminTrainersPage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "trainers:read")) redirect("/admin");
  const trainers = await getTrainerDirectory(actor, "");

  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Trainer management"
        description="Maintain authenticated trainer profiles, professional information and member assignments."
      />
      <TrainerManagementPanel
        trainers={trainers}
        canManageProfiles={hasPermission(actor, "trainers:write")}
        canManageAssignments={hasPermission(actor, "assignments:manage") && hasPermission(actor, "members:read")}
      />
    </>
  );
}
