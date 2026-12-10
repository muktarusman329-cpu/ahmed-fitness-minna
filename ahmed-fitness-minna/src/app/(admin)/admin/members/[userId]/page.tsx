import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MemberStatusControl } from "@/components/admin/MemberStatusControl";
import { MemberProfileForm } from "@/components/people/MemberProfileForm";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { Badge } from "@/components/ui/Badge";
import { Table } from "@/components/ui/Table";
import { hasPermission } from "@/lib/authorization";
import { formatNaira } from "@/lib/format";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { getMemberPaymentHistoryForAdmin } from "@/server/membership-service";
import { getMemberAttendanceHistoryForStaff } from "@/server/attendance-service";
import { settleData } from "@/server/resilience";

type RouteContext = { params: Promise<{ userId: string }> };

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unavailable"
    : new Intl.DateTimeFormat("en-NG", { dateStyle: "long" }).format(date);
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unavailable"
    : new Intl.DateTimeFormat("en-NG", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Lagos",
      }).format(date);
}

export default async function AdminMemberProfilePage({ params }: RouteContext) {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "members:read")) redirect("/admin");
  const { userId } = await params;
  const canReadPayments = hasPermission(actor, "payments:read");
  const canVerifyAttendance = hasPermission(actor, "attendance:verify");
  const [member, paymentsResult, attendanceResult] = await Promise.all([
    getMemberProfileForActor(actor, userId),
    canReadPayments
      ? settleData(getMemberPaymentHistoryForAdmin(actor, userId), "member payments")
      : Promise.resolve(null),
    canVerifyAttendance
      ? settleData(getMemberAttendanceHistoryForStaff(actor, userId), "member attendance")
      : Promise.resolve(null),
  ]);
  if (!member) notFound();

  const payments = paymentsResult?.ok ? paymentsResult.value : null;
  const paymentsFailed = paymentsResult !== null && !paymentsResult.ok;
  const attendance = attendanceResult?.ok ? attendanceResult.value : null;
  const attendanceFailed = attendanceResult !== null && !attendanceResult.ok;

  const showPrivateFields =
    actor.role === "Owner" || hasPermission(actor, "members:private:read");

  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title={member.fullName}
        description="Member account and profile information."
      />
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
          <details className="people-card admin-card-disclosure">
            <summary>
              <span>
                <strong>Member profile</strong>
                <small>Update contact details and private information.</small>
              </span>
            </summary>
            <MemberProfileForm
              member={member}
              endpoint={`/api/admin/members/${encodeURIComponent(member.userId)}`}
              showPrivateFields={showPrivateFields}
              heading={null}
            />
          </details>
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
        <article className="people-card" aria-labelledby="member-payments-title">
          <p className="dashboard-empty__index">PAYMENTS</p>
          <h2 id="member-payments-title">Payment history</h2>
          {paymentsFailed ? (
            <p role="status">Payment records could not be loaded right now. Refresh the page to try again.</p>
          ) : payments === null ? (
            <p>Payment records require payment read permission.</p>
          ) : payments.length ? (
            <Table label="Payment history table" variant="admin">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Status</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td data-label="Date">{formatDateTime(payment.paidAt ?? payment.createdAt)}</td>
                      <td data-label="Status">
                        <Badge
                          tone={
                            payment.status === "succeeded"
                              ? "success"
                              : payment.status === "failed"
                                ? "danger"
                                : "pending"
                          }
                        >
                          {payment.status === "succeeded"
                            ? "Succeeded"
                            : payment.status === "failed"
                              ? "Failed"
                              : "Pending"}
                        </Badge>
                        {payment.requiresReview ? <span>Needs review</span> : null}
                      </td>
                      <td data-label="Amount">{formatNaira(payment.amountNaira)}</td>
                      <td data-label="Reference">{payment.reference}</td>
                    </tr>
                  ))}
                </tbody>
          </Table>
          ) : (
            <p>No payment records have been recorded for this member.</p>
          )}
        </article>
        <article className="people-card" aria-labelledby="member-attendance-title">
          <p className="dashboard-empty__index">ATTENDANCE</p>
          <h2 id="member-attendance-title">Verified check-ins</h2>
          {attendanceFailed ? (
            <p role="status">Attendance records could not be loaded right now. Refresh the page to try again.</p>
          ) : attendance === null ? (
            <>
              <p>Attendance records require attendance verification permission.</p>
              <p><Link href="/admin/attendance">Review recorded attendance</Link></p>
            </>
          ) : attendance.length ? (
            <Table label="Attendance history table" variant="admin">
                <thead>
                  <tr>
                    <th scope="col">Gym day</th>
                    <th scope="col">Checked in</th>
                    <th scope="col">Plan</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((entry) => (
                    <tr key={entry.id}>
                      <td data-label="Gym day">{entry.checkInDate}</td>
                      <td data-label="Checked in">{formatDateTime(entry.checkedInAt)}</td>
                      <td data-label="Plan">{entry.planName}</td>
                    </tr>
                  ))}
                </tbody>
          </Table>
          ) : (
            <p>No attendance records have been recorded for this member.</p>
          )}
        </article>
      </section>
    </>
  );
}
