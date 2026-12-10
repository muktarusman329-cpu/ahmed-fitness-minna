import { redirect } from "next/navigation";
import { ProfilePictureCard } from "@/components/people/ProfilePictureCard";
import { SecondFactorPanel } from "@/components/auth/SecondFactorPanel";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePagePermission } from "@/server/authz";
import { canUseEmailOtp, resolveSecondFactorMethod } from "@/server/two-factor-policy";
import { isAuthEmailConfigured } from "@/lib/auth-email";
import { getStorageLimits } from "@/server/storage/config";

export const dynamic = "force-dynamic";

export default async function ReceptionProfilePage() {
  const actor = await requirePagePermission("attendance:verify");
  if (!["Owner", "Administrator", "Reception"].includes(actor.role)) {
    redirect("/dashboard");
  }
  // Owner and Administrator pass through here too, and their accounts are
  // authenticator-only, so the email-code panel is not theirs to see.
  const offersEmailCodes = canUseEmailOtp(actor.role);
  const secondFactorMethod = offersEmailCodes
    ? await resolveSecondFactorMethod(actor.userId, actor.twoFactorEnabled)
    : null;

  return (
    <>
      <RolePageHeading
        kicker="ENTRANCE WORKSPACE"
        className="reception-shell__heading"
        title="My profile"
        description="Manage your own profile picture. Only you can change it."
      />
      <ProfilePictureCard
        name={actor.name}
        email={actor.email}
        role={actor.role}
        initialImage={actor.image}
        maxBytes={getStorageLimits().maxImageBytes}
      />
      {offersEmailCodes ? (
        <SecondFactorPanel
          method={secondFactorMethod ?? "none"}
          emailDeliveryConfigured={isAuthEmailConfigured()}
        />
      ) : null}
    </>
  );
}
