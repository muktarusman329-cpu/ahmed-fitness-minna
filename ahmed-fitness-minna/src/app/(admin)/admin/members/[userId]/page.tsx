import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MemberStatusControl } from "@/components/admin/MemberStatusControl";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { MemberProfileForm } from "@/components/people/MemberProfileForm";
import { hasPermission } from "@/lib/authorization";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";

type RouteContext = { params: Promise<{ userId: string }> };

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unavailable"
    : new Intl.DateTimeFormat("en-NG", { dateStyle: "long" }).format(date);
}

export default async function AdminMemberProfilePage({ params }: RouteContext) {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "members:read")) redirect("/admin");
  const { userId } = await params;
  const [content, member] = await Promise.all([
    getContent(),
    getMemberProfileForActor(actor, userId),
  ]);
  if (!member) notFound();

  const showPrivateFields =
    actor.role === "Owner" || hasPermission(actor, "members:private:read");

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title={member.fullName}
      description="Member account and profile information."
    >
      <p className="people-back-link"><Link href="/admin/members">Back to members</Link></p>
      <div className="people-overview">
        <section className="people-card">
          <p className="dashboard-empty__index">ACCOUNT</p>
          <h2>{member.memberNumber ?? "Member number unavailable"}</h2>
          <dl className="people-facts">
            <div>
              <dt>Account status</dt>
              <dd>{member.accountStatus === "active" ? "Active" : member.accountStatus === "suspended" ? "Suspended" : "Verification pending"}</dd>
            </div>
            <div>
              <dt>Registered</dt>
              <dd>{formatDate(member.registeredAt)}</dd>
            </div>
            <div>
              <dt>Membership</dt>
              <dd>{member.membershipStatus === "none" ? "No membership" : member.membershipStatus}</dd>
            </div>
            {member.email ? (
              <div>
                <dt>Account email</dt>
                <dd>{member.email}</dd>
              </div>
            ) : null}
          </dl>
          {hasPermission(actor, "members:suspend") ? (
            <MemberStatusControl userId={member.userId} status={member.accountStatus} />
          ) : null}
        </section>

        {hasPermission(actor, "members:update") ? (
          <MemberProfileForm
            member={member}
            endpoint={`/api/admin/members/${encodeURIComponent(member.userId)}`}
            showPrivateFields={showPrivateFields}
            heading="Member profile"
          />
        ) : (
          <section className="people-card">
            <p className="dashboard-empty__index">MEMBER PROFILE</p>
            <h2>{member.fullName}</h2>
            <dl className="people-facts">
              {member.email ? <div><dt>Email</dt><dd>{member.email}</dd></div> : null}
              {member.phone ? <div><dt>Phone</dt><dd>{member.phone}</dd></div> : null}
              {member.dateOfBirth ? <div><dt>Date of birth</dt><dd>{member.dateOfBirth}</dd></div> : null}
              {member.address ? <div><dt>Address</dt><dd>{member.address}</dd></div> : null}
            </dl>
            <p className="people-hint">Profile editing is not enabled for your account.</p>
          </section>
        )}
      </div>

      <section className="people-card">
        <p className="dashboard-empty__index">ACCOUNT ACTIVITY</p>
        <h2>Recent administrative activity</h2>
        {member.recentActivity === null ? (
          <p>Activity details require audit-log read permission.</p>
        ) : member.recentActivity.length ? (
          <ul className="people-activity">
            {member.recentActivity.map((entry, index) => (
              <li key={`${entry.occurredAt}-${index}`}>
                <span>{entry.action.replaceAll(".", " ")}</span>
                <time dateTime={entry.occurredAt}>{formatDate(entry.occurredAt)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p>No administrative activity has been recorded for this account.</p>
        )}
      </section>

      <section className="people-empty-grid">
        <article className="people-card">
          <p className="dashboard-empty__index">PAYMENTS</p>
          <h2>Payment records are not available yet.</h2>
          <p>This profile will show genuine payment records once that module exists.</p>
        </article>
        <article className="people-card">
          <p className="dashboard-empty__index">ATTENDANCE</p>
          <h2>Verified check-ins</h2>
          {hasPermission(actor, "attendance:verify") ? (
            <p><Link href="/admin/attendance">Review recorded attendance</Link></p>
          ) : (
            <p>Attendance records are available only to staff with attendance verification permission.</p>
          )}
        </article>
      </section>
    </DashboardShell>
  );
}
