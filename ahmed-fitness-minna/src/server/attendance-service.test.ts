import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId, type Db } from "mongodb";
import type { AuthActor } from "@/lib/authorization";
import { ensureMemberProfile } from "@/server/member-management";
import { checkMembershipAccess } from "@/server/membership-service";
import {
  checkInMemberByNumber,
  checkInWithMembershipPass,
  getConfiguredAttendanceFacilityId,
  getAttendanceDateKey,
  getMemberAttendanceHistory,
  getMemberAttendanceHistoryForStaff,
  getMemberMembershipPass,
  issueOrRotateMemberPass,
} from "./attendance-service";
import { GYM_ID } from "./identity";

vi.mock("@/lib/database-initialization", () => ({
  ensureDatabaseIndexGroup: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/member-management", () => ({
  ensureMemberProfile: vi.fn(),
}));
vi.mock("@/server/membership-service", () => ({
  checkMembershipAccess: vi.fn(),
}));

const memberActor: AuthActor = {
  userId: "member-1",
  name: "Member One",
  email: "member@example.test",
  role: "Member",
  permissions: [],
  twoFactorEnabled: false,
};

const receptionist: AuthActor = {
  userId: "reception-1",
  name: "Reception One",
  email: "reception@example.test",
  role: "Reception",
  permissions: [],
  twoFactorEnabled: false,
};

const profile = {
  _id: new ObjectId(),
  gymId: GYM_ID,
  userId: memberActor.userId,
  memberNumber: "AF-000001",
  fullName: "Member One",
  phone: "",
  dateOfBirth: "",
  address: "",
  emergencyContact: { name: "", relationship: "", phone: "" },
  profilePhotoPath: "",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  createdBy: memberActor.userId,
};

function createDatabase() {
  let savedPass: Record<string, unknown> | null = null;
  const matchesFilter = (filter: Record<string, unknown>) =>
    savedPass !== null &&
    Object.entries(filter).every(([key, value]) => savedPass?.[key] === value);
  const passCollection = {
    findOne: vi.fn(async (filter: Record<string, unknown> = {}) =>
      matchesFilter(filter) ? savedPass : null),
    insertOne: vi.fn(async (value: Record<string, unknown>) => {
      savedPass = value;
      return { insertedId: value._id };
    }),
    findOneAndUpdate: vi.fn(async (
      filter: Record<string, unknown>,
      update: { $set: Record<string, unknown> },
    ) => {
      if (!matchesFilter(filter)) return null;
      savedPass = { ...savedPass, ...update.$set };
      return savedPass;
    }),
  };
  const roleCollection = {
    findOne: vi.fn(async (): Promise<Record<string, unknown>> => ({
      gymId: GYM_ID,
      userId: memberActor.userId,
      role: "Member",
    })),
  };
  const profileCollection = {
    findOne: vi.fn(async () => profile),
  };
  const attendanceCollection = {
    insertOne: vi.fn(async () => ({ acknowledged: true })),
    findOne: vi.fn(async () => null),
    find: vi.fn(() => ({
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([]),
    })),
    countDocuments: vi.fn(async () => 0),
  };
  const db = {
    collection: vi.fn((name: string) => {
      if (name === "membershipPasses") return passCollection;
      if (name === "roleAssignments") return roleCollection;
      if (name === "memberProfiles") return profileCollection;
      if (name === "attendanceRecords") return attendanceCollection;
      throw new Error(`Unexpected collection: ${name}`);
    }),
  } as unknown as Db;
  return {
    db,
    passCollection,
    roleCollection,
    attendanceCollection,
    getSavedPass: () => savedPass,
    setSavedPass: (value: Record<string, unknown> | null) => {
      savedPass = value;
    },
  };
}

describe("membership QR passes and attendance", () => {
  const originalSecret = process.env.BETTER_AUTH_SECRET;
  const originalFacilityId = process.env.GYM_FACILITY_ID;

  beforeEach(() => {
    process.env.BETTER_AUTH_SECRET = "test-only-membership-pass-secret-32-characters";
    vi.mocked(ensureMemberProfile).mockResolvedValue(profile);
    vi.mocked(checkMembershipAccess).mockResolvedValue({
      eligible: true,
      reason: "active",
      subscriptionId: new ObjectId().toHexString(),
      planName: "Current plan",
      startsAt: "2026-01-01T00:00:00.000Z",
      expiresAt: "2027-01-01T00:00:00.000Z",
    });
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = originalSecret;
    if (originalFacilityId === undefined) delete process.env.GYM_FACILITY_ID;
    else process.env.GYM_FACILITY_ID = originalFacilityId;
    vi.clearAllMocks();
  });

  it("stores an encrypted, hashed pass and returns it only to its member", async () => {
    const database = createDatabase();
    const created = await issueOrRotateMemberPass(memberActor, false, database.db);
    const stored = database.getSavedPass();

    expect(created.passCode).toMatch(/^AFM1\.[A-Za-z0-9_-]{43}$/);
    expect(stored).toMatchObject({
      gymId: GYM_ID,
      memberUserId: memberActor.userId,
      tokenHash: expect.any(String),
      encryptedToken: expect.any(String),
      iv: expect.any(String),
      authTag: expect.any(String),
      expiresAt: expect.any(Date),
    });
    expect(Date.parse(created.expiresAt ?? "")).toBeGreaterThan(Date.now());
    expect(JSON.stringify(stored)).not.toContain(created.passCode?.slice("AFM1.".length));
    await expect(getMemberMembershipPass(memberActor, database.db)).resolves.toEqual(created);
  });

  it("rotates the member pass without preserving the old token digest", async () => {
    const database = createDatabase();
    const first = await issueOrRotateMemberPass(memberActor, false, database.db);
    const originalHash = database.getSavedPass()?.tokenHash;

    const rotated = await issueOrRotateMemberPass(memberActor, true, database.db);

    expect(rotated.passCode).not.toBe(first.passCode);
    expect(database.getSavedPass()?.tokenHash).not.toBe(originalHash);
  });

  it("allows a member to issue a fresh pass after the encryption secret rotates", async () => {
    const database = createDatabase();
    const original = await issueOrRotateMemberPass(memberActor, false, database.db);
    process.env.BETTER_AUTH_SECRET = "rotated-test-membership-pass-secret-32-characters";

    await expect(getMemberMembershipPass(memberActor, database.db)).resolves.toMatchObject({
      passCode: null,
    });
    const replacement = await issueOrRotateMemberPass(memberActor, false, database.db);

    expect(replacement.passCode).not.toBe(original.passCode);
    await expect(
      checkInWithMembershipPass(
        receptionist,
        { passCode: original.passCode ?? "" },
        database.db,
      ),
    ).rejects.toThrow("The membership pass is not valid.");
  });

  it("rejects a pass immediately after regeneration revokes its previous token", async () => {
    const database = createDatabase();
    const original = await issueOrRotateMemberPass(memberActor, false, database.db);
    await issueOrRotateMemberPass(memberActor, true, database.db);

    await expect(
      checkInWithMembershipPass(
        receptionist,
        { passCode: original.passCode ?? "" },
        database.db,
      ),
    ).rejects.toThrow("The membership pass is not valid.");
    expect(database.attendanceCollection.insertOne).not.toHaveBeenCalled();
  });

  it("rejects expired passes and replaces them when the member requests a pass", async () => {
    const database = createDatabase();
    const original = await issueOrRotateMemberPass(memberActor, false, database.db);
    database.setSavedPass({
      ...database.getSavedPass(),
      expiresAt: new Date(Date.now() - 1),
    });

    await expect(
      checkInWithMembershipPass(
        receptionist,
        { passCode: original.passCode ?? "" },
        database.db,
      ),
    ).rejects.toThrow("The membership pass is not valid.");
    await expect(getMemberMembershipPass(memberActor, database.db)).resolves.toMatchObject({
      passCode: null,
    });

    const renewed = await issueOrRotateMemberPass(memberActor, false, database.db);
    expect(renewed.passCode).not.toBe(original.passCode);
    expect(Date.parse(renewed.expiresAt ?? "")).toBeGreaterThan(Date.now());
  });

  it("rejects passes scoped to a different gym", async () => {
    const database = createDatabase();
    const pass = await issueOrRotateMemberPass(memberActor, false, database.db);
    database.setSavedPass({ ...database.getSavedPass(), gymId: "another-gym" });

    await expect(
      checkInWithMembershipPass(
        receptionist,
        { passCode: pass.passCode ?? "" },
        database.db,
      ),
    ).rejects.toThrow("The membership pass is not valid.");
    expect(database.attendanceCollection.insertOne).not.toHaveBeenCalled();
  });

  it("rejects an unknown QR token", async () => {
    const database = createDatabase();

    await expect(
      checkInWithMembershipPass(
        receptionist,
        { passCode: `AFM1.${"a".repeat(43)}` },
        database.db,
      ),
    ).rejects.toThrow("The membership pass is not valid.");
    expect(database.attendanceCollection.insertOne).not.toHaveBeenCalled();
  });

  it("checks current membership eligibility before writing a successful attendance record", async () => {
    const database = createDatabase();
    const pass = await issueOrRotateMemberPass(memberActor, false, database.db);

    const result = await checkInWithMembershipPass(
      receptionist,
      { passCode: pass.passCode ?? "" },
      database.db,
    );

    expect(result).toMatchObject({
      status: "checked_in",
      eligible: true,
      member: { memberNumber: profile.memberNumber },
    });
    expect(checkMembershipAccess).toHaveBeenCalledWith(
      { memberUserId: memberActor.userId, facilityId: undefined },
      database.db,
    );
    expect(database.attendanceCollection.insertOne).toHaveBeenCalledOnce();
    expect(getAttendanceDateKey(new Date("2026-12-01T23:30:00.000Z"))).toBe("2026-12-02");
  });

  it("returns the existing daily check-in when concurrent scans hit the unique index", async () => {
    const database = createDatabase();
    const pass = await issueOrRotateMemberPass(memberActor, false, database.db);
    const duplicateError = Object.assign(new Error("duplicate"), { code: 11000 });
    const existing = {
      _id: new ObjectId(),
      memberName: profile.fullName,
      memberNumber: profile.memberNumber,
      planName: "Current plan",
      checkInDate: getAttendanceDateKey(),
      checkedInAt: new Date(),
      checkedInByName: receptionist.name,
      source: "qr" as const,
    };
    database.attendanceCollection.insertOne.mockRejectedValueOnce(duplicateError);
    database.attendanceCollection.findOne.mockResolvedValueOnce(existing as never);

    const result = await checkInWithMembershipPass(
      receptionist,
      { passCode: pass.passCode ?? "" },
      database.db,
    );

    expect(result.status).toBe("already_checked_in");
    expect(database.attendanceCollection.insertOne).toHaveBeenCalledOnce();
  });

  it("does not create attendance when membership access is denied", async () => {
    const database = createDatabase();
    const pass = await issueOrRotateMemberPass(memberActor, false, database.db);
    vi.mocked(checkMembershipAccess).mockResolvedValueOnce({
      eligible: false,
      reason: "suspended",
      subscriptionId: new ObjectId().toHexString(),
    });

    const result = await checkInWithMembershipPass(
      receptionist,
      { passCode: pass.passCode ?? "" },
      database.db,
    );

    expect(result).toMatchObject({ status: "denied", eligible: false, reason: "suspended" });
    expect(database.attendanceCollection.insertOne).not.toHaveBeenCalled();
  });

  it.each(["expired", "not_started", "suspended", "cancelled", "not_found"] as const)(
    "denies QR check-in for a %s membership",
    async (reason) => {
      const database = createDatabase();
      const pass = await issueOrRotateMemberPass(memberActor, false, database.db);
      vi.mocked(checkMembershipAccess).mockResolvedValueOnce({
        eligible: false,
        reason,
        subscriptionId: new ObjectId().toHexString(),
      });

      const result = await checkInWithMembershipPass(
        receptionist,
        { passCode: pass.passCode ?? "" },
        database.db,
      );

      expect(result).toMatchObject({ status: "denied", eligible: false, reason });
      expect(database.attendanceCollection.insertOne).not.toHaveBeenCalled();
    },
  );

  it("blocks check-in for a suspended member account", async () => {
    const database = createDatabase();
    const pass = await issueOrRotateMemberPass(memberActor, false, database.db);
    database.roleCollection.findOne.mockResolvedValueOnce({
      gymId: GYM_ID,
      userId: memberActor.userId,
      role: "Member",
      suspendedAt: new Date(),
    });

    const result = await checkInWithMembershipPass(
      receptionist,
      { passCode: pass.passCode ?? "" },
      database.db,
    );

    expect(result).toMatchObject({ status: "denied", eligible: false, reason: "account_suspended" });
    expect(checkMembershipAccess).not.toHaveBeenCalled();
    expect(database.attendanceCollection.insertOne).not.toHaveBeenCalled();
  });

  it("allows exact member-number check-in and keeps member history self-scoped", async () => {
    const database = createDatabase();
    const result = await checkInMemberByNumber(
      receptionist,
      { memberNumber: profile.memberNumber },
      database.db,
    );

    expect(result).toMatchObject({
      status: "checked_in",
      attendance: { source: "manual", memberNumber: profile.memberNumber },
    });
    expect(database.attendanceCollection.insertOne).toHaveBeenCalledOnce();

    await getMemberAttendanceHistory(memberActor, database.db);

    expect(database.attendanceCollection.find).toHaveBeenCalledWith({
      gymId: GYM_ID,
      memberUserId: memberActor.userId,
    });
  });

  it("does not let manual lookup bypass membership eligibility", async () => {
    const database = createDatabase();
    vi.mocked(checkMembershipAccess).mockResolvedValueOnce({
      eligible: false,
      reason: "not_found",
    });

    const result = await checkInMemberByNumber(
      receptionist,
      { memberNumber: profile.memberNumber },
      database.db,
    );

    expect(result).toMatchObject({ status: "denied", eligible: false, reason: "not_found" });
    expect(database.attendanceCollection.insertOne).not.toHaveBeenCalled();
  });

  it("rejects malformed server-side facility configuration", () => {
    process.env.GYM_FACILITY_ID = "f".repeat(81);
    expect(() => getConfiguredAttendanceFacilityId()).toThrow(
      "GYM_FACILITY_ID must not exceed 80 characters.",
    );
    delete process.env.GYM_FACILITY_ID;
  });

  it("blocks trainers from attendance verification even if given the permission array", async () => {
    const trainer: AuthActor = {
      ...receptionist,
      role: "Trainer",
      permissions: ["attendance:verify"],
    };
    const database = createDatabase();

    await expect(
      checkInWithMembershipPass(trainer, { passCode: `AFM1.${"a".repeat(43)}` }, database.db),
    ).rejects.toThrow("You do not have permission to verify attendance.");
  });
});

describe("staff member attendance history", () => {
  function createHistoryDb(records: Array<Record<string, unknown>>) {
    const cursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue(records),
    };
    const find = vi.fn(() => cursor);
    const db = {
      collection: vi.fn(() => ({ find })),
    } as unknown as Db;
    return { db, find, cursor };
  }

  it("returns the requested member's check-ins for attendance staff", async () => {
    const { db, find, cursor } = createHistoryDb([
      {
        _id: new ObjectId("507f1f77bcf86cd799439012"),
        gymId: GYM_ID,
        memberUserId: "member-1",
        checkInDate: "2026-12-02",
        checkedInAt: new Date("2026-12-02T07:15:00.000Z"),
        planName: "Monthly membership",
        checkedInByName: "Reception One",
        source: "qr",
      },
    ]);

    const result = await getMemberAttendanceHistoryForStaff(receptionist, "member-1", db);

    expect(find).toHaveBeenCalledWith({ gymId: GYM_ID, memberUserId: "member-1" });
    expect(cursor.limit).toHaveBeenCalledWith(50);
    expect(result).toEqual([
      {
        id: "507f1f77bcf86cd799439012",
        checkInDate: "2026-12-02",
        checkedInAt: "2026-12-02T07:15:00.000Z",
        planName: "Monthly membership",
        checkedInBy: "Reception One",
        source: "qr",
      },
    ]);
  });

  it("rejects members and staff without attendance verification permission", async () => {
    const { db } = createHistoryDb([]);

    await expect(
      getMemberAttendanceHistoryForStaff(memberActor, memberActor.userId, db),
    ).rejects.toThrow("You do not have permission to verify attendance.");
    await expect(
      getMemberAttendanceHistoryForStaff(
        { ...receptionist, role: "Administrator", permissions: [] },
        "member-1",
        db,
      ),
    ).rejects.toThrow("You do not have permission to verify attendance.");
  });
});
