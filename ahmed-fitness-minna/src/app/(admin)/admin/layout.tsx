import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminWorkspaceShell } from "@/components/auth/DashboardShell";
import { hasSatisfiedRoleMfa } from "@/lib/authorization";
import { isMfaEnforcementEnabled } from "@/lib/auth-config";
import { getContent } from "@/server/content";
import { isPrivilegedRole, requirePageActor } from "@/server/authz";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const actor = await requirePageActor();
  if (!isPrivilegedRole(actor.role)) redirect("/dashboard");
  const content = await getContent();
  const dateLabel = new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date());

  return (
    <AdminWorkspaceShell
      brand={content.brand}
      actor={actor}
      dateLabel={dateLabel}
      securityEnrollmentRequired={!hasSatisfiedRoleMfa(actor, isMfaEnforcementEnabled())}
    >
      {children}
    </AdminWorkspaceShell>
  );
}
