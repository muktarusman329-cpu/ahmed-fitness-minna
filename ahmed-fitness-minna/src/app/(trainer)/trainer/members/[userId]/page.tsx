import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";

type RouteContext = { params: Promise<{ userId: string }> };

export default async function AssignedMemberPage({ params }: RouteContext) {
  const actor = await requirePageRole("Trainer");
  const { userId } = await params;
  const [content, member] = await Promise.all([
    getContent(),
    getMemberProfileForActor(actor, userId),
  ]);
  if (!member) notFound();

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title={member.fullName}
      description="Member profile information available to your trainer permissions."
    >
      <p className="people-back-link"><Link href="/trainer">Back to trainer workspace</Link></p>
      <section className="people-card">
        <p className="dashboard-empty__index">ASSIGNED MEMBER</p>
        <h2>{member.memberNumber ?? "Member number unavailable"}</h2>
        <dl className="people-facts">
          <div>
            <dt>Account status</dt>
            <dd>{member.accountStatus === "active" ? "Active" : member.accountStatus === "suspended" ? "Suspended" : "Verification pending"}</dd>
          </div>
          <div>
            <dt>Registered</dt>
            <dd>{new Intl.DateTimeFormat("en-NG", { dateStyle: "long" }).format(new Date(member.registeredAt))}</dd>
          </div>
          {member.email ? <div><dt>Email</dt><dd>{member.email}</dd></div> : null}
          {member.phone ? <div><dt>Phone</dt><dd>{member.phone}</dd></div> : null}
          {member.dateOfBirth ? <div><dt>Date of birth</dt><dd>{member.dateOfBirth}</dd></div> : null}
          {member.address ? <div><dt>Address</dt><dd>{member.address}</dd></div> : null}
        </dl>
        {member.emergencyContact &&
        (member.emergencyContact.name || member.emergencyContact.phone) ? (
          <div className="people-contact">
            <h3>Emergency contact</h3>
            <p>{member.emergencyContact.name}</p>
            {member.emergencyContact.relationship ? <p>{member.emergencyContact.relationship}</p> : null}
            {member.emergencyContact.phone ? <p>{member.emergencyContact.phone}</p> : null}
          </div>
        ) : null}
      </section>
      <section className="people-empty-grid">
        <article className="people-card">
          <p className="dashboard-empty__index">TRAINING PLAN</p>
          <h2>Workout management is not active yet.</h2>
          <p>No training plan or session is currently recorded.</p>
        </article>
        <article className="people-card">
          <p className="dashboard-empty__index">PROGRESS</p>
          <h2>Progress tracking is not active yet.</h2>
          <p>No fitness measurements or progress data is displayed.</p>
        </article>
      </section>
    </DashboardShell>
  );
}
