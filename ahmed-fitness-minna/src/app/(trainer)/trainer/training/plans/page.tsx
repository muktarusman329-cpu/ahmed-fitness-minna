import { RolePageHeading } from "@/components/workspace/PageHeading";
import { TrainerPlansPanel } from "@/components/training/TrainerPlansPanel";
import { requirePageRole } from "@/server/authz";

export default async function TrainerPlansPage() {
  await requirePageRole("Trainer");

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
        title="Workout plans"
        description="Build and maintain structured programmes for the members assigned to your care."
      />
      <div className="training-page">
        <TrainerPlansPanel />
      </div>
    </>
  );
}
