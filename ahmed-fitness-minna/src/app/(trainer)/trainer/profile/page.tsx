import { ProfilePictureCard } from "@/components/people/ProfilePictureCard";
import { SecondFactorPanel } from "@/components/auth/SecondFactorPanel";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { resolveSecondFactorMethod } from "@/server/two-factor-policy";
import { isAuthEmailConfigured } from "@/lib/auth-email";
import { getStorageLimits } from "@/server/storage/config";

export const dynamic = "force-dynamic";

export default async function TrainerProfilePage() {
  const actor = await requirePageRole("Trainer");
  const secondFactorMethod = await resolveSecondFactorMethod(actor.userId, actor.twoFactorEnabled);

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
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
      <SecondFactorPanel
        method={secondFactorMethod ?? "none"}
        emailDeliveryConfigured={isAuthEmailConfigured()}
      />
    </>
  );
}
