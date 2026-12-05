import Link from "next/link";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getTrainerWorkspace } from "@/server/trainer-management";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export default async function TrainerMembersPage() {
  const actor = await requirePageRole("Trainer");
  const workspace = await getTrainerWorkspace(actor);

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
        title="Assigned members"
        description="Members currently assigned to your coaching care. Profile details are limited to your trainer permissions."
      />
      <div className="trainer-members-page">
        <p className="trainer-members-page__back">
          <Link href="/trainer">← Back to overview</Link>
        </p>

        <section className="trainer-members-summary" aria-label="Assignment summary">
          <div>
            <p className="role-kicker">YOUR ASSIGNMENTS</p>
            <h2>
              {workspace.assignedMembers.length
                ? `${workspace.assignedMembers.length} member${workspace.assignedMembers.length === 1 ? "" : "s"} in your care`
                : "No members assigned"}
            </h2>
            <p>Administrators manage these assignments. You can review only the members assigned to you.</p>
          </div>
          <span className="trainer-members-summary__count" aria-hidden="true">
            {workspace.assignedMembers.length.toLocaleString("en-NG")}
          </span>
        </section>

        {workspace.assignedMembers.length ? (
          <div className="trainer-member-grid">
            {workspace.assignedMembers.map((member) => (
              <article className="trainer-member-card" key={member.userId}>
                <span className="trainer-member-card__avatar" aria-hidden="true">
                  {initials(member.fullName)}
                </span>
                <div className="trainer-member-card__copy">
                  <h2>{member.fullName}</h2>
                  <p>{member.memberNumber || "Member number pending"}</p>
                  <small>Assigned {formatDate(member.assignedAt)}</small>
                </div>
                <Link
                  className="trainer-member-card__link"
                  href={`/trainer/members/${encodeURIComponent(member.userId)}`}
                  aria-label={`View ${member.fullName}'s assigned profile`}
                >
                  View profile <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <section className="trainer-empty trainer-empty--page">
            <span className="trainer-empty__icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="9" cy="8" r="3.5" />
                <path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5M18 20a5 5 0 0 0-2-4" />
              </svg>
            </span>
            <h2>No assigned members yet</h2>
            <p>Once an administrator assigns members to you, their profile links will appear here.</p>
          </section>
        )}
      </div>
    </>
  );
}
