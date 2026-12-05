import { RolePageHeading } from "@/components/workspace/PageHeading";
import { TrainerSchedulePanel } from "@/components/training/TrainerSchedulePanel";
import { requirePageRole } from "@/server/authz";

export default async function TrainerSchedulePage() {
  await requirePageRole("Trainer");

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
        title="Training schedule"
        description="Schedule one-to-one sessions and keep every session's outcome current."
      />
      <div className="training-page">
        <TrainerSchedulePanel />
      </div>
    </>
  );
}
