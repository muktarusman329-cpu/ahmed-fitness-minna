import Link from "next/link";
import { notFound } from "next/navigation";
import { MemberWorkspaceShell } from "@/components/member/MemberWorkspaceShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { getMemberMembershipData } from "@/server/membership-service";
import { getMemberAttendanceHistory } from "@/server/attendance-service";
import { isEmailVerificationEnabled } from "@/lib/auth-config";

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
  const [content, member, membership, attendanceHistory] = await Promise.all([
    getContent(),
    getMemberProfileForActor(actor, actor.userId),
    getMemberMembershipData(actor),
    getMemberAttendanceHistory(actor),
  ]);
  if (!member) notFound();

  const currentSubscription = membership.subscriptions.find((subscription) => {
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
  const latestPayment = membership.payments[0] ?? null;
  const latestCheckIn = attendanceHistory[0] ?? null;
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

  return (
    <MemberWorkspaceShell
      brand={content.brand}
      actor={actor}
      memberNumber={member.memberNumber ?? "Pending"}
      title="Your overview"
      description="Your membership, recent activity and next steps at a glance."
    >
      <div className="member-overview">
        <section className="member-overview__welcome" aria-labelledby="member-welcome-title">
          <div>
            <p className="member-kicker">TRAIN. TRANSFORM. THRIVE.</p>
            <h2 id="member-welcome-title">{greeting}, {firstName}.</h2>
            <p>Your membership journey starts here.</p>
          </div>
          <div className="member-overview__member">
            <span className="member-overview__avatar" aria-hidden="true">
              {member.fullName.trim().charAt(0).toUpperCase()}
            </span>
            <span>
              <strong>{member.fullName}</strong>
              <small>Member #{member.memberNumber ?? "Assigning"}</small>
            </span>
          </div>
        </section>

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

        {membership.pendingCheckout ? (
          <section className="member-overview__notice" role="status">
            <span aria-hidden="true">i</span>
            <p>
              <strong>Payment in progress:</strong> {membership.pendingCheckout.planName}.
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
                {currentSubscription
                  ? currentSubscription.status === "cancelled" ? "Access active" : "Active"
                  : membership.pendingCheckout ? "Pending" : "Not active"}
              </span>
            </div>
            <p className="member-overview-card__label">Current membership</p>
            <h2>{currentSubscription?.planName ?? "No active plan"}</h2>
            <p className="member-overview-card__detail">
              {currentSubscription
                ? "Your verified membership is active."
                : membership.pendingCheckout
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
            <h2>{currentSubscription?.expiresAt ? formatDate(currentSubscription.expiresAt) : "No expiry date"}</h2>
            <p className="member-overview-card__detail">
              {daysUntilExpiry !== null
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
            <h2>{attendanceHistory.length.toLocaleString("en-NG")}</h2>
            <p className="member-overview-card__detail">
              {latestCheckIn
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
            <h2>{latestPayment ? formatNaira(latestPayment.amountNaira) : "No payments yet"}</h2>
            <p className="member-overview-card__detail">
              {latestPayment
                ? `${latestPayment.status === "succeeded" ? "Paid" : latestPayment.status} · ${formatDate(latestPayment.paidAt ?? latestPayment.createdAt)}`
                : "Verified payments will appear here."}
            </p>
            <Link href="/membership#payment-history-title" className="member-overview-card__link">
              Payment history <span aria-hidden="true">→</span>
            </Link>
          </article>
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
    </MemberWorkspaceShell>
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
