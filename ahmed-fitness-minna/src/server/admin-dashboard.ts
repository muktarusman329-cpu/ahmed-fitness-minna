import "server-only";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID, type AuditAction } from "@/server/identity";
import { trackFailure } from "@/server/resilience";

type MonthlyValue = {
  month: string;
  value: number;
};

export type AdminDashboardSnapshot = {
  memberAccounts: number | null;
  staffAccounts: number | null;
  leadEnquiries: number | null;
  activeMemberships: number | null;
  expiringMemberships: number | null;
  monthlyRevenueKobo: number | null;
  todaysAttendance: number | null;
  memberGrowth: MonthlyValue[] | null;
  revenueTrend: MonthlyValue[] | null;
  attendanceTrend: MonthlyValue[] | null;
  recentActivity: Array<{ action: AuditAction; occurredAt: string }> | null;
  unavailable: string[];
};

type AuditProjection = {
  action: AuditAction;
  occurredAt: Date;
};

type MonthlyAggregate = {
  _id: string;
  value: number;
};

export type ActiveMemberEntry = {
  memberUserId: string;
  memberName: string;
  memberNumber: string;
  checkIns: number;
};

type ActiveMemberAggregate = {
  _id: string;
  memberName: string;
  memberNumber: string;
  checkIns: number;
};

const ACTIVE_MEMBER_WINDOW_DAYS = 30;

function getMonthKeys(at: Date, count: number): string[] {
  const parts = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(at);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (count - index - 1), 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

function startOfLagosMonth(monthKey: string): Date {
  const [year, month] = monthKey.split("-").map(Number);
  const utcMidnight = Date.UTC(year, month - 1, 1);
  const localParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMidnight));
  const value = (type: string) => Number(localParts.find((part) => part.type === type)?.value);
  const localAsUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"));
  return new Date(utcMidnight - (localAsUtc - utcMidnight));
}

function fillMonthlyValues(
  months: string[],
  records: MonthlyAggregate[],
): MonthlyValue[] {
  const values = new Map(records.map((record) => [record._id, record.value]));
  return months.map((month) => ({ month, value: values.get(month) ?? 0 }));
}

/** Ranks members by recorded check-ins so the dashboard never invents a leaderboard. */
export async function getMostActiveMembers(
  actor: AuthActor,
  at = new Date(),
  limit = 5,
): Promise<ActiveMemberEntry[] | null> {
  if (!hasPermission(actor, "attendance:verify")) return null;

  const db = await getDb();
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
  const windowStart = new Date(`${todayKey}T00:00:00.000Z`);
  windowStart.setUTCDate(windowStart.getUTCDate() - (ACTIVE_MEMBER_WINDOW_DAYS - 1));
  const fromKey = windowStart.toISOString().slice(0, 10);

  const rows = await db
    .collection("attendanceRecords")
    .aggregate<ActiveMemberAggregate>([
      {
        $match: {
          gymId: GYM_ID,
          checkInDate: { $gte: fromKey, $lte: todayKey },
        },
      },
      {
        $group: {
          _id: "$memberUserId",
          memberName: { $first: "$memberName" },
          memberNumber: { $first: "$memberNumber" },
          checkIns: { $sum: 1 },
        },
      },
      { $sort: { checkIns: -1, memberName: 1 } },
      { $limit: limit },
    ])
    .toArray();

  return rows
    .filter((row) => typeof row._id === "string" && row.checkIns > 0)
    .map((row) => ({
      memberUserId: row._id,
      memberName: row.memberName,
      memberNumber: row.memberNumber,
      checkIns: row.checkIns,
    }));
}

export async function getAdminDashboardSnapshot(
  actor: AuthActor,
  at = new Date(),
): Promise<AdminDashboardSnapshot> {
  const canReadMembers = hasPermission(actor, "members:read");
  const canReadStaff = hasPermission(actor, "staff:read");
  const canReadLeads = hasPermission(actor, "leads:read");
  const canReadAudit = hasPermission(actor, "audit:read");
  const canReadSubscriptions = hasPermission(actor, "subscriptions:read");
  const canReadPayments = hasPermission(actor, "payments:read");
  const canReadAttendance = hasPermission(actor, "attendance:verify");

  if (
    !canReadMembers &&
    !canReadStaff &&
    !canReadLeads &&
    !canReadAudit &&
    !canReadSubscriptions &&
    !canReadPayments &&
    !canReadAttendance
  ) {
    return {
      memberAccounts: null,
      staffAccounts: null,
      leadEnquiries: null,
      activeMemberships: null,
      expiringMemberships: null,
      monthlyRevenueKobo: null,
      todaysAttendance: null,
      memberGrowth: null,
      revenueTrend: null,
      attendanceTrend: null,
      recentActivity: null,
      unavailable: [],
    };
  }

  const db = await getDb();
  const months = getMonthKeys(at, 6);
  const monthStart = startOfLagosMonth(months[0]);
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
  const membershipFilter = {
    gymId: GYM_ID,
    status: "active",
    startsAt: { $lte: at },
    expiresAt: { $gt: at },
  };
  const subscriptions = db.collection("subscriptions");
  const failures: string[] = [];
  const [
    memberAccounts,
    staffAccounts,
    leadEnquiries,
    recentActivity,
    activeMemberships,
    expiringMemberships,
    revenueTrend,
    todaysAttendance,
    attendanceTrend,
    memberGrowth,
  ] = await Promise.all([
    canReadMembers
      ? trackFailure(
          db.collection("roleAssignments").countDocuments({ gymId: GYM_ID, role: "Member" }),
          "member accounts",
          failures,
        )
      : Promise.resolve(null),
    canReadStaff
      ? trackFailure(
          db.collection("roleAssignments").countDocuments({
            gymId: GYM_ID,
            role: { $in: ["Owner", "Administrator", "Trainer", "Reception"] },
          }),
          "staff accounts",
          failures,
        )
      : Promise.resolve(null),
    canReadLeads
      ? trackFailure(
          db.collection("leads").countDocuments({}),
          "lead enquiries",
          failures,
        )
      : Promise.resolve(null),
    canReadAudit
      ? trackFailure(
          db
            .collection<AuditProjection>("auditLogs")
            .find({ gymId: GYM_ID })
            .sort({ occurredAt: -1 })
            .limit(5)
            .project<AuditProjection>({ action: 1, occurredAt: 1 })
            .toArray()
            .then((entries) =>
              entries.map((entry) => ({
                action: entry.action,
                occurredAt: entry.occurredAt.toISOString(),
              })),
            ),
          "recent activity",
          failures,
        )
      : Promise.resolve(null),
    canReadSubscriptions
      ? trackFailure(
          subscriptions.countDocuments(membershipFilter),
          "active memberships",
          failures,
        )
      : Promise.resolve(null),
    canReadSubscriptions
      ? trackFailure(
          subscriptions.countDocuments({
            ...membershipFilter,
            expiresAt: { $gt: at, $lte: new Date(at.getTime() + 30 * 24 * 60 * 60 * 1000) },
          }),
          "expiring memberships",
          failures,
        )
      : Promise.resolve(null),
    canReadPayments
      ? trackFailure(
          db.collection("paymentTransactions").aggregate<MonthlyAggregate>([
            {
              $match: {
                gymId: GYM_ID,
                status: "succeeded",
                paidAt: { $gte: monthStart, $lte: at },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: "%Y-%m",
                    date: "$paidAt",
                    timezone: "Africa/Lagos",
                  },
                },
                value: { $sum: "$amountKobo" },
              },
            },
          ]).toArray().then((rows) => fillMonthlyValues(months, rows)),
          "revenue trend",
          failures,
        )
      : Promise.resolve(null),
    canReadAttendance
      ? trackFailure(
          db.collection("attendanceRecords").countDocuments({
            gymId: GYM_ID,
            checkInDate: todayKey,
          }),
          "today's attendance",
          failures,
        )
      : Promise.resolve(null),
    canReadAttendance
      ? trackFailure(
          db.collection("attendanceRecords").aggregate<MonthlyAggregate>([
            {
              $match: {
                gymId: GYM_ID,
                checkInDate: { $gte: `${months[0]}-01`, $lte: todayKey },
              },
            },
            {
              $group: {
                _id: { $substrBytes: ["$checkInDate", 0, 7] },
                value: { $sum: 1 },
              },
            },
          ]).toArray().then((rows) => fillMonthlyValues(months, rows)),
          "attendance trend",
          failures,
        )
      : Promise.resolve(null),
    canReadMembers
      ? trackFailure(
          db.collection("roleAssignments").aggregate<MonthlyAggregate>([
            {
              $match: {
                gymId: GYM_ID,
                role: "Member",
                assignedAt: { $gte: monthStart, $lte: at },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: "%Y-%m",
                    date: "$assignedAt",
                    timezone: "Africa/Lagos",
                  },
                },
                value: { $sum: 1 },
              },
            },
          ]).toArray().then((rows) => fillMonthlyValues(months, rows)),
          "member growth",
          failures,
        )
      : Promise.resolve(null),
  ]);

  return {
    memberAccounts,
    staffAccounts,
    leadEnquiries,
    activeMemberships,
    expiringMemberships,
    monthlyRevenueKobo: revenueTrend
      ? revenueTrend[revenueTrend.length - 1]?.value ?? 0
      : null,
    todaysAttendance,
    memberGrowth,
    revenueTrend,
    attendanceTrend,
    recentActivity,
    unavailable: failures,
  };
}
