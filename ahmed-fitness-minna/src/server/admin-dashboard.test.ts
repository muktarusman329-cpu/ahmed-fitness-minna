import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/mongodb";
import type { AuthActor } from "@/server/authz";
import { GYM_ID } from "@/server/identity";
import { getAdminDashboardSnapshot, getMostActiveMembers } from "./admin-dashboard";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

function createActor(overrides: Partial<AuthActor> = {}): AuthActor {
  return {
    userId: "dashboard-user",
    name: "Dashboard User",
    email: "dashboard@example.test",
    role: "Administrator",
    permissions: [],
    twoFactorEnabled: true,
    ...overrides,
  };
}

describe("admin dashboard snapshot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not query dashboard data when the actor has no corresponding permissions", async () => {
    await expect(
      getAdminDashboardSnapshot(createActor(), new Date("2026-12-02T10:00:00.000Z")),
    ).resolves.toMatchObject({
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
    });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("does not rank members without attendance permission", async () => {
    await expect(
      getMostActiveMembers(createActor(), new Date("2026-12-02T10:00:00.000Z")),
    ).resolves.toBeNull();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("ranks members from real attendance records within the 30-day window", async () => {
    const aggregate = vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([
        { _id: "member-1", memberName: "Ada Obi", memberNumber: "AF-000001", checkIns: 9 },
        { _id: "member-2", memberName: "Bala Musa", memberNumber: "AF-000002", checkIns: 4 },
      ]),
    });
    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn(() => ({ aggregate })),
    } as never);

    const result = await getMostActiveMembers(
      createActor({ role: "Owner" }),
      new Date("2026-12-02T10:00:00.000Z"),
    );

    expect(result).toEqual([
      { memberUserId: "member-1", memberName: "Ada Obi", memberNumber: "AF-000001", checkIns: 9 },
      { memberUserId: "member-2", memberName: "Bala Musa", memberNumber: "AF-000002", checkIns: 4 },
    ]);
    const pipeline = aggregate.mock.calls[0][0] as Array<Record<string, unknown>>;
    expect(pipeline[0]).toEqual({
      $match: {
        gymId: GYM_ID,
        checkInDate: { $gte: "2026-11-03", $lte: "2026-12-02" },
      },
    });
  });

  it("returns metrics aggregated from gym-scoped records for an Owner", async () => {
    const roleAssignments = {
      countDocuments: vi.fn().mockImplementation(async (filter: { role: string }) =>
        filter.role === "Member" ? 12 : 3,
      ),
      aggregate: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([{ _id: "2026-12", value: 2 }]),
      }),
    };
    const subscriptions = {
      countDocuments: vi.fn().mockImplementation(async (filter: { expiresAt: Record<string, Date> }) =>
        "$lte" in filter.expiresAt ? 2 : 9,
      ),
    };
    const payments = {
      aggregate: vi.fn().mockImplementation((pipeline: Array<Record<string, unknown>>) => ({
        toArray: vi.fn().mockResolvedValue(
          (pipeline[1].$group as { _id: unknown })._id === null
            ? [{ _id: null, value: 123450 }]
            : [{ _id: "2026-12", value: 123450 }],
        ),
      })),
    };
    const attendance = {
      countDocuments: vi.fn().mockResolvedValue(4),
      aggregate: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([{ _id: "2026-12", value: 4 }]),
      }),
    };
    const leads = { countDocuments: vi.fn().mockResolvedValue(7) };
    const auditCursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      project: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([]),
    };
    const auditLogs = { find: vi.fn().mockReturnValue(auditCursor) };
    const db = {
      collection: vi.fn((name: string) => {
        const collections: Record<string, unknown> = {
          roleAssignments,
          subscriptions,
          paymentTransactions: payments,
          attendanceRecords: attendance,
          leads,
          auditLogs,
        };
        return collections[name];
      }),
    };
    vi.mocked(getDb).mockResolvedValue(db as never);

    const snapshot = await getAdminDashboardSnapshot(
      createActor({ role: "Owner" }),
      new Date("2026-12-02T10:00:00.000Z"),
    );

    expect(snapshot).toMatchObject({
      memberAccounts: 12,
      staffAccounts: 3,
      leadEnquiries: 7,
      activeMemberships: 9,
      expiringMemberships: 2,
      monthlyRevenueKobo: 123450,
      todaysAttendance: 4,
      memberGrowth: [{ month: "2026-07", value: 0 }, { month: "2026-08", value: 0 },
        { month: "2026-09", value: 0 }, { month: "2026-10", value: 0 },
        { month: "2026-11", value: 0 }, { month: "2026-12", value: 2 }],
      revenueTrend: [{ month: "2026-07", value: 0 }, { month: "2026-08", value: 0 },
        { month: "2026-09", value: 0 }, { month: "2026-10", value: 0 },
        { month: "2026-11", value: 0 }, { month: "2026-12", value: 123450 }],
      attendanceTrend: [{ month: "2026-07", value: 0 }, { month: "2026-08", value: 0 },
        { month: "2026-09", value: 0 }, { month: "2026-10", value: 0 },
        { month: "2026-11", value: 0 }, { month: "2026-12", value: 4 }],
      recentActivity: [],
    });
    expect(roleAssignments.countDocuments).toHaveBeenCalledWith(
      { gymId: GYM_ID, role: "Member" },
    );
    expect(attendance.countDocuments).toHaveBeenCalledWith(
      expect.objectContaining({ gymId: GYM_ID, checkInDate: "2026-12-02" }),
    );
  });

  it("keeps the dashboard usable when a single metric query fails", async () => {
    const roleAssignments = {
      countDocuments: vi.fn().mockResolvedValue(12),
      aggregate: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([]),
      }),
    };
    const subscriptions = {
      countDocuments: vi.fn().mockResolvedValue(9),
    };
    const payments = {
      aggregate: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([]),
      }),
    };
    const attendance = {
      countDocuments: vi.fn().mockResolvedValue(4),
      aggregate: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([]),
      }),
    };
    const leads = {
      countDocuments: vi.fn().mockRejectedValue(new Error("leads collection unavailable")),
    };
    const auditCursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      project: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([]),
    };
    const auditLogs = { find: vi.fn().mockReturnValue(auditCursor) };
    const db = {
      collection: vi.fn((name: string) => {
        const collections: Record<string, unknown> = {
          roleAssignments,
          subscriptions,
          paymentTransactions: payments,
          attendanceRecords: attendance,
          leads,
          auditLogs,
        };
        return collections[name];
      }),
    };
    vi.mocked(getDb).mockResolvedValue(db as never);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const snapshot = await getAdminDashboardSnapshot(
      createActor({ role: "Owner" }),
      new Date("2026-12-02T10:00:00.000Z"),
    );

    expect(snapshot).toMatchObject({
      memberAccounts: 12,
      activeMemberships: 9,
      todaysAttendance: 4,
      leadEnquiries: null,
      unavailable: ["lead enquiries"],
    });
    consoleError.mockRestore();
  });
});
