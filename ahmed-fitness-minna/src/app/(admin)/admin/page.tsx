import Link from "next/link";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getAdminDashboardSnapshot } from "@/server/admin-dashboard";
import { hasPermission } from "@/lib/authorization";

function formatMonth(month: string): string {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-NG", { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, value - 1, 1)));
}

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
  return <span className="admin-metric__icon" aria-hidden="true">{children}</span>;
}

function TrendPanel({
  title,
  description,
  values,
  formatValue = (value) => value.toLocaleString("en-NG"),
}: {
  title: string;
  description: string;
  values: Array<{ month: string; value: number }> | null;
  formatValue?: (value: number) => string;
}) {
  const hasData = Boolean(values?.some((entry) => entry.value > 0));
  const maximum = Math.max(0, ...(values ?? []).map((entry) => entry.value));

  return (
    <section className="admin-panel admin-trend" aria-label={title}>
      <div className="admin-panel__heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {values ? <span className="admin-trend__period">Last 6 months</span> : null}
      </div>
      {values && hasData ? (
        <div className="admin-trend__chart" role="list" aria-label={`${title}, monthly values`}>
          {values.map((entry) => {
            const height = entry.value > 0 ? Math.max(6, (entry.value / maximum) * 100) : 0;
            return (
              <div
                className="admin-trend__column"
                key={entry.month}
                role="listitem"
                aria-label={`${formatMonth(entry.month)}: ${formatValue(entry.value)}`}
              >
                <span className="admin-trend__value">
                  {entry.value > 0 ? formatValue(entry.value) : ""}
                </span>
                <div className="admin-trend__track">
                  <span className="admin-trend__bar" style={{ height: `${height}%` }} />
                </div>
                <span className="admin-trend__month">{formatMonth(entry.month)}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="admin-trend__empty">
          {values
            ? "There is no recorded activity for this period yet."
            : "This information is not available with your current permissions."}
        </p>
      )}
    </section>
  );
}

export default async function AdminPage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  const now = new Date();
  const [content, overview] = await Promise.all([
    getContent(),
    getAdminDashboardSnapshot(actor, now),
  ]);
  const metrics = [
    overview.memberAccounts !== null
      ? {
          label: "Registered members",
          value: overview.memberAccounts.toLocaleString("en-NG"),
          icon: <MetricIcon><svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg></MetricIcon>,
        }
      : null,
    overview.activeMemberships !== null
      ? {
          label: "Active memberships",
          value: overview.activeMemberships.toLocaleString("en-NG"),
          icon: <MetricIcon><svg viewBox="0 0 24 24"><path d="m6.5 6.5 11 11M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 10l7-7M14 21l7-7" /></svg></MetricIcon>,
        }
      : null,
    overview.expiringMemberships !== null
      ? {
          label: "Expiring in 30 days",
          value: overview.expiringMemberships.toLocaleString("en-NG"),
          icon: <MetricIcon><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></MetricIcon>,
        }
      : null,
    overview.monthlyRevenueKobo !== null
      ? {
          label: "Revenue this month",
          value: new Intl.NumberFormat("en-NG", {
            style: "currency",
            currency: "NGN",
            maximumFractionDigits: 0,
          }).format(overview.monthlyRevenueKobo / 100),
          icon: <MetricIcon><svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></svg></MetricIcon>,
        }
      : null,
    overview.todaysAttendance !== null
      ? {
          label: "Check-ins today",
          value: overview.todaysAttendance.toLocaleString("en-NG"),
          icon: <MetricIcon><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></svg></MetricIcon>,
        }
      : null,
    overview.staffAccounts !== null
      ? {
          label: "Staff accounts",
          value: overview.staffAccounts.toLocaleString("en-NG"),
          icon: <MetricIcon><svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg></MetricIcon>,
        }
      : null,
    overview.leadEnquiries !== null
      ? {
          label: "Lead enquiries",
          value: overview.leadEnquiries.toLocaleString("en-NG"),
          icon: <MetricIcon><svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></svg></MetricIcon>,
        }
      : null,
  ].filter((metric): metric is NonNullable<typeof metric> => metric !== null);
  const dateLabel = new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(now);
  const greeting = getGreeting(now);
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

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Dashboard"
      description="Your gym at a glance. Key activity, operations and records in one place."
      dateLabel={dateLabel}
    >
      <div className="admin-dashboard">
        <section className="admin-welcome" aria-labelledby="admin-welcome-title">
          <div>
            <p className="admin-section-kicker">BUSINESS OVERVIEW</p>
            <h2 id="admin-welcome-title">{greeting}, {actor.name.split(" ")[0]}.</h2>
            <p>Here is what is happening at your gym.</p>
          </div>
          <span className="admin-welcome__date">{dateLabel}</span>
        </section>

        <section className="admin-dashboard-section" aria-labelledby="admin-metrics-title">
          <div className="admin-section-heading">
            <div>
              <p className="admin-section-kicker">AT A GLANCE</p>
              <h2 id="admin-metrics-title">Key metrics</h2>
            </div>
          </div>
          {metrics.length > 0 ? (
            <dl className="admin-metric-grid">
              {metrics.map((metric) => (
                <div className="admin-metric" key={metric.label}>
                  <div className="admin-metric__top">
                    <dt>{metric.label}</dt>
                    {metric.icon}
                  </div>
                  <dd>{metric.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="admin-dashboard-empty">
              Your account does not currently have permission to view operational totals.
            </p>
          )}
        </section>

        <section className="admin-dashboard-section" aria-labelledby="admin-trends-title">
          <div className="admin-section-heading">
            <div>
              <p className="admin-section-kicker">PERFORMANCE</p>
              <h2 id="admin-trends-title">Activity over time</h2>
            </div>
          </div>
          <div className="admin-trend-grid">
            <TrendPanel
              title="Member growth"
              description="New member accounts"
              values={overview.memberGrowth}
            />
            <TrendPanel
              title="Revenue"
              description="Verified payment volume"
              values={overview.revenueTrend}
              formatValue={(value) => new Intl.NumberFormat("en-NG", {
                style: "currency",
                currency: "NGN",
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(value / 100)}
            />
            <TrendPanel
              title="Attendance"
              description="Recorded member check-ins"
              values={overview.attendanceTrend}
            />
          </div>
        </section>

        {quickActions.length > 0 ? (
          <section className="admin-dashboard-section" aria-labelledby="admin-actions-title">
            <div className="admin-section-heading">
              <div>
                <p className="admin-section-kicker">SHORTCUTS</p>
                <h2 id="admin-actions-title">Quick actions</h2>
              </div>
            </div>
            <div className="admin-quick-actions">
              {quickActions.map((action) => (
                <Link className="admin-quick-action" href={action.href} key={action.href}>
                  <span className="admin-quick-action__icon" aria-hidden="true">
                    <QuickActionIcon name={action.icon} />
                  </span>
                  <span className="admin-quick-action__copy">
                    <strong>{action.label}</strong>
                    <small>{action.detail}</small>
                  </span>
                  <span className="admin-quick-action__arrow" aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {overview.recentActivity ? (
          <section className="admin-dashboard-section" aria-labelledby="admin-activity-title">
            <div className="admin-section-heading">
              <div>
                <p className="admin-section-kicker">AUDIT LOG</p>
                <h2 id="admin-activity-title">Recent administrative activity</h2>
              </div>
            </div>
            {overview.recentActivity.length > 0 ? (
              <ul className="admin-activity__list">
                {overview.recentActivity.map((entry, index) => (
                  <li key={`${entry.action}-${entry.occurredAt}-${index}`}>
                    <span className="admin-activity__marker" aria-hidden="true" />
                    <span className="admin-activity__action">{entry.action.replaceAll(".", " ")}</span>
                    <time dateTime={entry.occurredAt}>
                      {new Intl.DateTimeFormat("en-NG", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Africa/Lagos",
                      }).format(new Date(entry.occurredAt))}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="admin-dashboard-empty">No administrative activity has been recorded yet.</p>
            )}
          </section>
        ) : null}
      </div>
    </DashboardShell>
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
