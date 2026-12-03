import Link from "next/link";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getTrainerWorkspace } from "@/server/trainer-management";

export default async function TrainerPage() {
  const actor = await requirePageRole("Trainer");
  const [content, workspace] = await Promise.all([
    getContent(),
    getTrainerWorkspace(actor),
  ]);
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Trainer workspace"
      description="Your profile and assigned member access, scoped to your coaching role."
    >
      <div className="people-overview">
        <section className="people-card">
          <p className="dashboard-empty__index">TRAINER PROFILE</p>
          {workspace.profile.configured ? (
            <>
              <h2>{workspace.profile.title || "Trainer profile"}</h2>
              {workspace.profile.bio ? <p>{workspace.profile.bio}</p> : null}
              {workspace.profile.phone ? <p>Contact phone: {workspace.profile.phone}</p> : null}
              {workspace.profile.specialties?.length ? (
                <p><strong>Specialties:</strong> {workspace.profile.specialties.join(", ")}</p>
              ) : null}
              {workspace.profile.qualifications?.length ? (
                <p><strong>Qualifications:</strong> {workspace.profile.qualifications.join(", ")}</p>
              ) : null}
            </>
          ) : (
            <>
              <h2>Your trainer profile is not configured.</h2>
              <p>Contact an administrator to set up your professional information.</p>
            </>
          )}
        </section>
        <section className="people-card">
          <p className="dashboard-empty__index">AVAILABILITY</p>
          <h2>Weekly availability</h2>
          {workspace.profile.availability?.length ? (
            <ul className="people-availability-list">
              {workspace.profile.availability.map((slot, index) => (
                <li key={`${slot.dayOfWeek}-${slot.start}-${index}`}>
                  <span>{days[slot.dayOfWeek]}</span>
                  <span>{slot.start}-{slot.end}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>No availability has been configured.</p>
          )}
        </section>
      </div>
      <section className="people-card">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">ASSIGNED MEMBERS</p>
            <h2>Members in your care</h2>
          </div>
          <span className="people-count">{workspace.assignedMembers.length} shown</span>
        </div>
        {workspace.assignedMembers.length ? (
          <ul className="people-assignment-list">
            {workspace.assignedMembers.map((member) => (
              <li key={member.userId}>
                <span>
                  <strong>{member.fullName}</strong>
                  {member.memberNumber ? ` · ${member.memberNumber}` : ""}
                </span>
                <Link className="people-row-link" href={`/trainer/members/${encodeURIComponent(member.userId)}`}>
                  View assigned profile
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="people-empty">
            <h3>No member assignments are available.</h3>
            <p>Assigned members will appear here only after an administrator assigns them.</p>
          </div>
        )}
      </section>
      <section className="people-empty-grid">
        <article className="people-card">
          <p className="dashboard-empty__index">SCHEDULE</p>
          <h2>Training schedule is not active yet.</h2>
          <p>Availability does not represent scheduled sessions.</p>
        </article>
        <article className="people-card">
          <p className="dashboard-empty__index">WORKOUTS & PROGRESS</p>
          <h2>Training record tools are not active yet.</h2>
          <p>No workout plans, sessions or progress records are simulated.</p>
        </article>
      </section>
    </DashboardShell>
  );
}
