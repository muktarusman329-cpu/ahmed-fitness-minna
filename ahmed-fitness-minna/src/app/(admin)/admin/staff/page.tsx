import { redirect } from "next/navigation";
import { StaffManagementPanel } from "@/components/admin/StaffManagementPanel";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { hasPermission } from "@/lib/authorization";
import { requirePageRole } from "@/server/authz";
import { getAssignablePermissions, getStaffDirectory } from "@/server/staff-management";

export default async function AdminStaffPage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "staff:read")) redirect("/admin");
  const staff = await getStaffDirectory(actor);
  const permissionOptions = {
    Administrator: getAssignablePermissions(actor, "Administrator"),
    Trainer: getAssignablePermissions(actor, "Trainer"),
    Reception: getAssignablePermissions(actor, "Reception"),
  };

  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Staff management"
        description="Review staff access and assign only permissions you are authorized to grant."
      />
      <StaffManagementPanel
        staff={staff}
        permissionOptions={permissionOptions}
        canInvite={actor.role === "Owner"}
        canManagePermissions={hasPermission(actor, "staff:write")}
        canManageAccounts={actor.role === "Owner"}
      />
      <section className="people-card">
        <p className="dashboard-empty__index">RECEPTION ROLE</p>
        <h2>Purpose-limited access</h2>
        <p>
          Reception accounts can sign members in with a membership pass or member number and
          review recorded attendance. They cannot open member profiles, payment records or
          business settings.
        </p>
      </section>
    </>
  );
}
