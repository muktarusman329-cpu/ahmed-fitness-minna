import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnalyticsChart } from "@/components/admin/AnalyticsChart";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getAdminDashboardSnapshot, getMostActiveMembers } from "@/server/admin-dashboard";
import { settleData } from "@/server/resilience";
import { hasPermission } from "@/lib/authorization";

function getGreeting(at: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-NG", {
      timeZone: "Africa/Lagos",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .find((part) => part.type === "hour")?.value,
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

function MetricIcon({ children }: { children: ReactNode }) {
  return <span className="dash-metric__icon" aria-hidden="true">{children}</span>;
}

type DashboardMetric = {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
};

export default async function AdminPage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  const now = new Date();
  const [content, overview, topMembersResult] = await Promise.all([
    getContent(),
    getAdminDashboardSnapshot(actor, now),
    settleData(getMostActiveMembers(actor, now), "most active members"),
  ]);
  const topMembers = topMembersResult.ok ? topMembersResult.value : null;
  const topMembersFailed = !topMembersResult.ok;
  const canReadMembers = hasPermission(actor, "members:read");

  const primaryCandidates: Array<DashboardMetric | null> = [
    overview.memberAccounts !== null
      ? {
          label: "Registered members",
          value: overview.memberAccounts.toLocaleString("en-NG"),
          hint: "All member accounts",
          icon: <MetricIcon><UsersGlyph /></MetricIcon>,
        }
      : null,
    overview.activeMemberships !== null
      ? {
          label: "Active memberships",
          value: overview.activeMemberships.toLocaleString("en-NG"),
          hint: "Currently valid",
          icon: <MetricIcon><BoltGlyph /></MetricIcon>,
        }
      : null,
    overview.monthlyRevenueKobo !== null
      ? {
          label: "Revenue this month",
          value: naira.format(overview.monthlyRevenueKobo / 100),
          hint: "Verified payments",
          icon: <MetricIcon><CardGlyph /></MetricIcon>,
        }
      : null,
    overview.todaysAttendance !== null
      ? {
          label: "Check-ins today",
          value: overview.todaysAttendance.toLocaleString("en-NG"),
          hint: "Recorded attendance",
          icon: <MetricIcon><CheckGlyph /></MetricIcon>,
        }
      : null,
  ];
  const primaryMetrics = primaryCandidates.filter(
    (metric): metric is DashboardMetric => metric !== null,
  );

  const secondaryCandidates: Array<DashboardMetric | null> = [
    overview.expiringMemberships !== null
      ? {
          label: "Expiring in 30 days",
          value: overview.expiringMemberships.toLocaleString("en-NG"),
          icon: <MetricIcon><ClockGlyph /></MetricIcon>,
        }
      : null,
    overview.staffAccounts !== null
      ? {
          label: "Staff accounts",
          value: overview.staffAccounts.toLocaleString("en-NG"),
          icon: <MetricIcon><StaffGlyph /></MetricIcon>,
        }
      : null,
    overview.leadEnquiries !== null
      ? {
          label: "Lead enquiries",
          value: overview.leadEnquiries.toLocaleString("en-NG"),
          icon: <MetricIcon><ChatGlyph /></MetricIcon>,
        }
      : null,
  ];
  const secondaryMetrics = secondaryCandidates.filter(
    (metric): metric is DashboardMetric => metric !== null,
  );

  const configuredHero = content.gallery[0]?.image ?? content.hero.poster;
  const heroImage = {
    src: configuredHero?.src ?? "/content/gallery/1052927587906402493.jpg",
    alt: configuredHero?.alt ?? "Members training at AHMED FITNESS",
  };

  const quickActions = [
    hasPermission(actor, "members:create")
      ? { href: "/admin/members", label: "Add a member", detail: "Create a member account", icon: "plus" }
      : null,
    hasPermission(actor, "membership-plans:write")
      ? { href: "/admin/membership-plans", label: "Create a plan", detail: "Set up membership options", icon: "plan" }
      : null,
    hasPermission(actor, "payments:read")
      ? { href: "/admin/payments", label: "View payments", detail: "Review verified payments", icon: "payment" }
      : null,
    hasPermission(actor, "attendance:verify")
      ? { href: "/admin/attendance", label: "Attendance", detail: "Review today's check-ins", icon: "attendance" }
      : null,
  ].filter((action): action is NonNullable<typeof action> => action !== null);

  const dateLabel = new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(now);
  const greeting = getGreeting(now);
  const firstName = actor.name.trim().split(/\s+/)[0] || actor.name;

  return (
    <>
      <div className="admin-dashboard admin-dashboard--premium">
        {overview.unavailable.length > 0 ? (
          <p className="dash-notice" role="status">
            Some dashboard figures could not be loaded right now
            ({overview.unavailable.join(", ")}). Refresh the page to try again.
          </p>
        ) : null}
        <section className="dash-hero" aria-labelledby="admin-welcome-title">
          <div className="dash-hero__body">
            <p className="dash-eyebrow">BUSINESS OVERVIEW</p>
            <h2 id="admin-welcome-title">
              {greeting}, <span>{firstName}</span>.
            </h2>
            <p className="dash-hero__lede">
              Here is how {content.brand.name} is performing today — membership, revenue,
              attendance and recent operations in one place.
            </p>
            <div className="dash-hero__meta">
              <span className="dash-hero__date">{dateLabel}</span>
              <span className="dash-hero__role">{actor.role} access</span>
            </div>
          </div>
          <div className="dash-hero__media">
            <Image
              src={heroImage.src}
              alt={heroImage.alt}
              fill
              priority
              sizes="(max-width: 900px) 100vw, 44vw"
            />
            <div className="dash-hero__veil" aria-hidden="true" />
            <span className="dash-hero__wordmark" aria-hidden="true">
              {content.brand.shortName}
            </span>
          </div>
        </section>

        <section className="dash-analytics" aria-label="Key metrics and performance">
          <AnalyticsChart
            data={{
              growth: overview.memberGrowth,
              revenue: overview.revenueTrend,
              attendance: overview.attendanceTrend,
            }}
          />
          <div className="dash-metric-grid">
            {primaryMetrics.length > 0 ? (
              primaryMetrics.map((metric) => (
                <article className="dash-metric" key={metric.label}>
                  <div className="dash-metric__top">
                    <p>{metric.label}</p>
                    {metric.icon}
                  </div>
                  <strong>{metric.value}</strong>
                  {metric.hint ? <small>{metric.hint}</small> : null}
                </article>
              ))
            ) : (
              <p className="dash-empty">
                Your account does not currently have permission to view operational totals.
              </p>
            )}
          </div>
        </section>

        {secondaryMetrics.length > 0 ? (
          <dl className="dash-stat-strip" aria-label="More business figures">
            {secondaryMetrics.map((metric) => (
              <div key={metric.label}>
                {metric.icon}
                <dt>{metric.label}</dt>
                <dd>{metric.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {quickActions.length > 0 ? (
          <article className="admin-card dash-shortcuts dash-shortcuts--bar" aria-label="Quick actions">
            <div className="admin-card__heading">
              <div>
                <p className="admin-card__kicker">SHORTCUTS</p>
                <h2>Quick actions</h2>
              </div>
            </div>
            <div className="dash-shortcuts__list">
              {quickActions.map((action) => (
                <Link className="dash-shortcut" href={action.href} key={action.href}>
                  <span className="dash-shortcut__icon" aria-hidden="true">
                    <QuickActionIcon name={action.icon} />
                  </span>
                  <span className="dash-shortcut__copy">
                    <strong>{action.label}</strong>
                    <small>{action.detail}</small>
                  </span>
                  <span className="dash-shortcut__arrow" aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          </article>
        ) : null}

        <section
          className={`dash-operations${
            overview.recentActivity === null || (topMembers === null && !topMembersFailed)
              ? " is-aside-only"
              : ""
          }`}
          aria-label="Operations and activity"
        >
          {overview.recentActivity !== null ? (
            <article className="admin-card dash-activity" id="recent-activity">
              <div className="admin-card__heading">
                <div>
                  <p className="admin-card__kicker">AUDIT LOG</p>
                  <h2>Recent administrative activity</h2>
                </div>
                <span className="dash-pill">Latest {overview.recentActivity.length || 0}</span>
              </div>
              {overview.recentActivity.length > 0 ? (
                <ul className="dash-activity__list">
                  {overview.recentActivity.map((entry, index) => (
                    <li key={`${entry.action}-${entry.occurredAt}-${index}`}>
                      <span className="dash-activity__marker" aria-hidden="true" />
                      <span className="dash-activity__copy">
                        <span className="dash-activity__action">
                          {entry.action.replaceAll(".", " ")}
                        </span>
                        <time dateTime={entry.occurredAt}>
                          {new Intl.DateTimeFormat("en-NG", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Africa/Lagos",
                          }).format(new Date(entry.occurredAt))}
                        </time>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dash-empty">No administrative activity has been recorded yet.</p>
              )}
            </article>
          ) : null}

          {topMembers !== null ? (
            <aside className="dash-aside">
              <article className="admin-card dash-top-members">
                <div className="admin-card__heading">
                  <div>
                    <p className="admin-card__kicker">ENGAGEMENT</p>
                    <h2>Most active members</h2>
                    <p className="admin-card__sub">Check-ins in the last 30 days</p>
                  </div>
                </div>
                {topMembers.length > 0 ? (
                  <ol className="dash-top-members__list">
                    {topMembers.map((member, index) => {
                      const rowContent = (
                        <>
                          <span className="dash-top-members__rank">{index + 1}</span>
                          <span className="dash-top-members__avatar" aria-hidden="true">
                            {member.memberName.trim().charAt(0).toUpperCase()}
                          </span>
                          <span className="dash-top-members__copy">
                            <strong>{member.memberName}</strong>
                            <small>{member.memberNumber}</small>
                          </span>
                          <span className="dash-top-members__count">
                            <strong>{member.checkIns}</strong>
                            <small>visits</small>
                          </span>
                        </>
                      );
                      return (
                        <li key={member.memberUserId}>
                          {canReadMembers ? (
                            <Link href={`/admin/members/${member.memberUserId}`}>{rowContent}</Link>
                          ) : (
                            <div>{rowContent}</div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="dash-empty">No member check-ins have been recorded in this period.</p>
                )}
              </article>
            </aside>
          ) : topMembersFailed ? (
            <aside className="dash-aside">
              <article className="admin-card dash-top-members">
                <div className="admin-card__heading">
                  <div>
                    <p className="admin-card__kicker">ENGAGEMENT</p>
                    <h2>Most active members</h2>
                  </div>
                </div>
                <p className="dash-empty">
                  Member engagement could not be loaded right now. Refresh the page to try again.
                </p>
              </article>
            </aside>
          ) : null}
        </section>
      </div>
    </>
  );
}

function QuickActionIcon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    plus: <><path d="M12 5v14M5 12h14" /></>,
    plan: <><path d="m6.5 6.5 11 11M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 10l7-7M14 21l7-7" /></>,
    payment: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
    attendance: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

function UsersGlyph() {
  return (
    <Glyph>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </Glyph>
  );
}

function BoltGlyph() {
  return <Glyph><path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z" /></Glyph>;
}

function CardGlyph() {
  return (
    <Glyph>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 15h4" />
    </Glyph>
  );
}

function CheckGlyph() {
  return <Glyph><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></Glyph>;
}

function ClockGlyph() {
  return <Glyph><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Glyph>;
}

function StaffGlyph() {
  return (
    <Glyph>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </Glyph>
  );
}

function ChatGlyph() {
  return (
    <Glyph>
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" />
    </Glyph>
  );
}
