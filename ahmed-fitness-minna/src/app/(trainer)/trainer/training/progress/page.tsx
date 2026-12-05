import { RolePageHeading } from "@/components/workspace/PageHeading";
import { TrainerProgressPanel } from "@/components/training/TrainerProgressPanel";
import { requirePageRole } from "@/server/authz";

export default async function TrainerProgressPage() {
  await requirePageRole("Trainer");

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
        title="Progress records"
        description="Record check-ins and track what changes for every member in your care."
      />
      <div className="training-page">
        <TrainerProgressPanel />
      </div>
    </>
  );
}
