import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  CheckCircleIcon,
  ClockIcon,
  CreditCardIcon,
  DumbbellIcon,
  MessageIcon,
  PlusIcon,
  ArrowRightIcon,
  UsersIcon,
  ZapIcon,
} from "@/components/ui/Icons";
import { AnalyticsChart } from "@/components/admin/AnalyticsChart";
import { EmptyState } from "@/components/ui/EmptyState";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getAdminDashboardSnapshot, getMostActiveMembers } from "@/server/admin-dashboard";
import { settleData } from "@/server/resilience";
import { hasPermission } from "@/lib/authorization";
import { formatNaira } from "@/lib/format";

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
          icon: <MetricIcon><UsersIcon size="control" /></MetricIcon>,
        }
      : null,
    overview.activeMemberships !== null
      ? {
          label: "Active memberships",
          value: overview.activeMemberships.toLocaleString("en-NG"),
          hint: "Currently valid",
          icon: <MetricIcon><ZapIcon size="control" /></MetricIcon>,
        }
      : null,
    overview.monthlyRevenueKobo !== null
      ? {
          label: "Revenue this month",
          value: formatNaira(overview.monthlyRevenueKobo / 100),
          hint: "Verified payments",
          icon: <MetricIcon><CreditCardIcon size="control" /></MetricIcon>,
        }
      : null,
    overview.todaysAttendance !== null
      ? {
          label: "Check-ins today",
          value: overview.todaysAttendance.toLocaleString("en-NG"),
          hint: "Recorded attendance",
          icon: <MetricIcon><CheckCircleIcon size="control" /></MetricIcon>,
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
          icon: <MetricIcon><ClockIcon size="control" /></MetricIcon>,
        }
      : null,
    overview.staffAccounts !== null
      ? {
          label: "Staff accounts",
          value: overview.staffAccounts.toLocaleString("en-NG"),
          icon: <MetricIcon><UsersIcon size="control" /></MetricIcon>,
        }
      : null,
    overview.leadEnquiries !== null
      ? {
          label: "Lead enquiries",
          value: overview.leadEnquiries.toLocaleString("en-NG"),
          icon: <MetricIcon><MessageIcon size="control" /></MetricIcon>,
        }
      : null,
  ];
  const secondaryMetrics = secondaryCandidates.filter(
    (metric): metric is DashboardMetric => metric !== null,
  );

  const configuredHero =
    content.hero.poster ?? content.hero.slides[0] ?? content.gallery[0]?.image;
  const heroImage = {
    src: configuredHero?.src ?? "/content/gallery/1052927587906402493.jpg",
    alt: configuredHero?.alt ?? "Members training at LAMAR FITNESS",
  };

  const quickActions = [
    hasPermission(actor, "members:create")
      ? { href: "/admin/members", label: "Add a member", detail: "Create a member account", icon: "plus" as const }
      : null,
    hasPermission(actor, "membership-plans:write")
      ? { href: "/admin/membership-plans", label: "Create a plan", detail: "Set up membership options", icon: "plan" as const }
      : null,
    hasPermission(actor, "payments:read")
      ? { href: "/admin/payments", label: "View payments", detail: "Review verified payments", icon: "payment" as const }
      : null,
    hasPermission(actor, "attendance:verify")
      ? { href: "/admin/attendance", label: "Attendance", detail: "Review today's check-ins", icon: "attendance" as const }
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
            <h1 id="admin-welcome-title">
              {greeting}, <span>{firstName}</span>.
            </h1>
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
              <EmptyState
                size="compact"
                headingLevel={3}
                title="Your account does not currently have permission to view operational totals."
              />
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
                  <span className="dash-shortcut__arrow" aria-hidden="true"><ArrowRightIcon size="micro" /></span>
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
                <EmptyState
                  size="compact"
                  headingLevel={3}
                  title="No administrative activity has been recorded yet."
                />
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
                  <EmptyState
                    size="compact"
                    headingLevel={3}
                    title="No member check-ins have been recorded in this period."
                  />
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
                <EmptyState
                  size="compact"
                  headingLevel={3}
                  tone="warning"
                  title="Member engagement could not be loaded right now. Refresh the page to try again."
                />
              </article>
            </aside>
          ) : null}
        </section>
      </div>
    </>
  );
}

type QuickActionIconName = keyof typeof QUICK_ACTION_ICONS;

const QUICK_ACTION_ICONS = {
  plus: PlusIcon,
  plan: DumbbellIcon,
  payment: CreditCardIcon,
  attendance: CheckCircleIcon,
} as const;

function QuickActionIcon({ name }: { name: QuickActionIconName }) {
  const Icon = QUICK_ACTION_ICONS[name];
  return <Icon size="control" />;
}

