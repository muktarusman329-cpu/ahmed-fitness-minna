import Link from "next/link";
import { notFound } from "next/navigation";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { getMemberMembershipData } from "@/server/membership-service";
import {
  getMemberAttendanceHistory,
  getMemberMembershipPass,
} from "@/server/attendance-service";
import { isEmailVerificationEnabled } from "@/lib/auth-config";
import { settleData } from "@/server/resilience";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "long",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function formatNaira(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default async function AccountPage() {
  const actor = await requirePageRole("Member");
  const now = new Date();
  const [member, membershipResult, attendanceResult, passResult] = await Promise.all([
    getMemberProfileForActor(actor, actor.userId),
    settleData(getMemberMembershipData(actor), "member membership"),
    settleData(getMemberAttendanceHistory(actor), "member attendance"),
    settleData(getMemberMembershipPass(actor), "member pass"),
  ]);
  if (!member) notFound();

  const membership = membershipResult.ok ? membershipResult.value : null;
  const attendanceHistory = attendanceResult.ok ? attendanceResult.value : null;
  const membershipPass = passResult.ok ? passResult.value : null;
  const hasPartialFailure = !membership || !attendanceHistory || !membershipPass;

  const currentSubscription = membership?.subscriptions.find((subscription) => {
    if (subscription.status !== "active" && subscription.status !== "cancelled") return false;
    return Boolean(
      subscription.startsAt &&
      subscription.expiresAt &&
      new Date(subscription.startsAt).getTime() <= now.getTime() &&
      new Date(subscription.expiresAt).getTime() > now.getTime(),
    );
  });
  const daysUntilExpiry = currentSubscription?.expiresAt
    ? Math.max(
        0,
        Math.ceil((new Date(currentSubscription.expiresAt).getTime() - now.getTime()) / 86_400_000),
      )
    : null;
  const pendingCheckout = membership?.pendingCheckout ?? null;
  const latestPayment = membership?.payments[0] ?? null;
  const latestCheckIn = attendanceHistory?.[0] ?? null;
  const greetingHour = Number(
    new Intl.DateTimeFormat("en-NG", {
      timeZone: "Africa/Lagos",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now).find((part) => part.type === "hour")?.value,
  );
  const greeting = greetingHour < 12
    ? "Good morning"
    : greetingHour < 17
      ? "Good afternoon"
      : "Good evening";
  const firstName = member.fullName.trim().split(/\s+/)[0] || "Member";
  const passActive = membershipPass
    ? Boolean(
        membershipPass.passCode &&
        membershipPass.expiresAt &&
        new Date(membershipPass.expiresAt).getTime() > now.getTime(),
      )
    : null;

  return (
    <>
      <MemberPageHeading
        title="Your overview"
        description="Your membership, recent activity and next steps at a glance."
      />
      <div className="member-overview">
        <section className="member-overview__welcome" aria-labelledby="member-welcome-title">
          <div>
            <p className="member-kicker">TRAIN. TRANSFORM. THRIVE.</p>
            <h2 id="member-welcome-title">{greeting}, {firstName}.</h2>
            <p>Your membership journey starts here.</p>
          </div>
          <div className="member-overview__member">
            <UserAvatar
              className="member-overview__avatar"
              name={member.fullName}
              image={actor.image}
            />
            <span>
              <strong>{member.fullName}</strong>
              <small>Member #{member.memberNumber ?? "Assigning"}</small>
            </span>
          </div>
        </section>

        {hasPartialFailure ? (
          <section className="member-overview__notice" role="status">
            <span aria-hidden="true">i</span>
            <p>
              Some sections could not be loaded right now. Refresh the page to try again, or
              contact the gym if this keeps happening.
            </p>
          </section>
        ) : null}

        {member.accountStatus === "suspended" ? (
          <section className="member-overview__notice is-warning" role="status">
            <span aria-hidden="true">!</span>
            <p><strong>Account access suspended.</strong> Please contact the gym team for assistance.</p>
          </section>
        ) : member.accountStatus === "unverified" && isEmailVerificationEnabled() ? (
          <section className="member-overview__notice is-warning" role="status">
            <span aria-hidden="true">!</span>
            <p><strong>Email verification pending.</strong> Some account features may remain unavailable until verified.</p>
          </section>
        ) : member.accountStatus === "unverified" ? (
          <section className="member-overview__notice" role="status">
            <span aria-hidden="true">i</span>
            <p>Email verification is disabled. Your email address has not been verified.</p>
          </section>
        ) : null}

        {pendingCheckout ? (
          <section className="member-overview__notice" role="status">
            <span aria-hidden="true">i</span>
            <p>
              <strong>Payment in progress:</strong> {pendingCheckout.planName}.
              Membership access activates only after payment is confirmed.{" "}
              <Link href="/membership">Review membership</Link>
            </p>
          </section>
        ) : null}

        <section className="member-overview__summary" aria-label="Member summaries">
          <article className="member-overview-card">
            <div className="member-overview-card__top">
              <span className="member-overview-card__icon" aria-hidden="true">
                <OverviewIcon name="membership" />
              </span>
              <span className={`member-overview-card__status${currentSubscription ? " is-active" : " is-inactive"}`}>
                {membership === null
                  ? "Unavailable"
                  : currentSubscription
                    ? currentSubscription.status === "cancelled" ? "Access active" : "Active"
                    : pendingCheckout ? "Pending" : "Not active"}
              </span>
            </div>
            <p className="member-overview-card__label">Current membership</p>
            <h2>{membership === null ? "Membership unavailable" : currentSubscription?.planName ?? "No active plan"}</h2>
            <p className="member-overview-card__detail">
              {membership === null
                ? "We couldn't load your membership details. Refresh the page to try again."
                : currentSubscription
                  ? "Your verified membership is active."
                  : pendingCheckout
                    ? "Your payment is awaiting confirmation."
                    : "Explore plans available from your gym."}
            </p>
            <Link href="/membership" className="member-overview-card__link">
              Membership details <span aria-hidden="true">→</span>
            </Link>
          </article>

          <article className="member-overview-card">
            <div className="member-overview-card__top">
              <span className="member-overview-card__icon" aria-hidden="true">
                <OverviewIcon name="calendar" />
              </span>
            </div>
            <p className="member-overview-card__label">Expiry & renewal</p>
            <h2>
              {membership === null
                ? "Unavailable"
                : currentSubscription?.expiresAt
                  ? formatDate(currentSubscription.expiresAt)
                  : "No expiry date"}
            </h2>
            <p className="member-overview-card__detail">
              {membership === null
                ? "Expiry details could not be loaded. Refresh the page to try again."
                : daysUntilExpiry !== null
                  ? daysUntilExpiry === 0
                    ? "Expires today"
                    : `${daysUntilExpiry} day${daysUntilExpiry === 1 ? "" : "s"} remaining`
                  : currentSubscription
                    ? "Your membership is active."
                    : "Choose a plan to get started."}
            </p>
            <Link href="/membership" className="member-overview-card__link">
              View plans <span aria-hidden="true">→</span>
            </Link>
          </article>

          <article className="member-overview-card">
            <div className="member-overview-card__top">
              <span className="member-overview-card__icon" aria-hidden="true">
                <OverviewIcon name="attendance" />
              </span>
            </div>
            <p className="member-overview-card__label">Recent attendance</p>
            <h2>{attendanceHistory ? attendanceHistory.length.toLocaleString("en-NG") : "—"}</h2>
            <p className="member-overview-card__detail">
              {attendanceHistory === null
                ? "Attendance could not be loaded right now. Refresh the page to try again."
                : latestCheckIn
                  ? `${attendanceHistory.length === 50 ? "Latest 50 visits · " : ""}Last visit ${formatDate(latestCheckIn.checkedInAt)}`
                  : "Your successful check-ins will appear here."}
            </p>
            <Link href="/account/access" className="member-overview-card__link">
              Access & attendance <span aria-hidden="true">→</span>
            </Link>
          </article>

          <article className="member-overview-card">
            <div className="member-overview-card__top">
              <span className="member-overview-card__icon" aria-hidden="true">
                <OverviewIcon name="payment" />
              </span>
            </div>
            <p className="member-overview-card__label">Latest payment</p>
            <h2>
              {membership === null
                ? "Unavailable"
                : latestPayment
                  ? formatNaira(latestPayment.amountNaira)
                  : "No payments yet"}
            </h2>
            <p className="member-overview-card__detail">
              {membership === null
                ? "Payment history could not be loaded. Refresh the page to try again."
                : latestPayment
                  ? `${latestPayment.status === "succeeded" ? "Paid" : latestPayment.status} · ${formatDate(latestPayment.paidAt ?? latestPayment.createdAt)}`
                  : "Verified payments will appear here."}
            </p>
            <Link href="/membership#payment-history-title" className="member-overview-card__link">
              Payment history <span aria-hidden="true">→</span>
            </Link>
          </article>
        </section>

        <section className="member-access-strip" aria-labelledby="member-pass-status-title">
          <span className="member-access-strip__icon" aria-hidden="true"><OverviewIcon name="access" /></span>
          <div className="member-access-strip__copy">
            <p className="member-kicker">GYM ACCESS PASS</p>
            <h2 id="member-pass-status-title">
              {passActive === null
                ? "Pass status unavailable"
                : passActive
                  ? "Your pass is ready"
                  : "No active pass yet"}
            </h2>
            <p>
              {passActive === null
                ? "We couldn't check your access pass right now. Refresh the page to try again."
                : passActive && membershipPass?.expiresAt
                  ? `Valid until ${formatDate(membershipPass.expiresAt)}. Eligibility is verified live at the entrance.`
                  : "Create a secure QR pass when you are ready to check in at reception."}
            </p>
          </div>
          <span className={`member-access-strip__status${passActive ? " is-active" : ""}`}>
            {passActive === null ? "Unavailable" : passActive ? "Active" : "Not created"}
          </span>
          <Link className="member-access-strip__link" href="/account/access">
            {passActive === null ? "View access" : passActive ? "Manage pass" : "Create pass"}{" "}
            <span aria-hidden="true">→</span>
          </Link>
        </section>

        <section className="member-overview__actions" aria-labelledby="member-actions-title">
          <div className="member-overview__section-heading">
            <div>
              <p className="member-kicker">QUICK ACTIONS</p>
              <h2 id="member-actions-title">Where would you like to go?</h2>
            </div>
          </div>
          <div className="member-overview__action-grid">
            <QuickAction href="/account/access" title="Gym access & attendance" detail="Open your membership pass and recent check-ins." icon="access" />
            <QuickAction href="/membership" title="Membership & payments" detail="Review your plan, subscription and payment history." icon="membership" />
            <QuickAction href="/account/profile" title="My profile" detail="Update your contact and emergency details." icon="profile" />
            <QuickAction href="/account/security" title="Account security" detail="Review supported sign-in and password recovery options." icon="security" />
          </div>
        </section>
      </div>
    </>
  );
}

function QuickAction({
  href,
  title,
  detail,
  icon,
}: {
  href: string;
  title: string;
  detail: string;
  icon: "access" | "membership" | "profile" | "security";
}) {
  return (
    <Link href={href} className="member-overview-action">
      <span className="member-overview-action__icon" aria-hidden="true"><OverviewIcon name={icon} /></span>
      <span className="member-overview-action__copy">
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <span className="member-overview-action__arrow" aria-hidden="true">→</span>
    </Link>
  );
}

function OverviewIcon({ name }: { name: "membership" | "calendar" | "attendance" | "payment" | "access" | "profile" | "security" }) {
  const paths = {
    membership: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    attendance: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    payment: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
    access: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    profile: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
    security: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2" /></>,
  };
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
