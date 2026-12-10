import { redirect } from "next/navigation";
import { hasSatisfiedRoleMfa } from "@/lib/authorization";
import { isMfaEnforcementEnabled } from "@/lib/auth-config";
import { requirePageActor } from "@/server/authz";

export default async function DashboardRedirectPage() {
  const actor = await requirePageActor();
  if (actor.role === "Owner" || actor.role === "Administrator") {
    redirect(
      hasSatisfiedRoleMfa(actor, isMfaEnforcementEnabled())
        ? "/admin"
        : "/admin/security",
    );
  }
  if (actor.role === "Reception") redirect("/reception");
  if (actor.role === "Trainer") redirect("/trainer");
  redirect("/account");
}
