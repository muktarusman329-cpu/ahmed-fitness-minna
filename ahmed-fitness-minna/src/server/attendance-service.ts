import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import {
  membershipPassCodeSchema,
  type attendanceDirectoryQuerySchema,
} from "@/config/attendance-schema";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import { getDb } from "@/lib/mongodb";
import { ensureMemberProfile } from "@/server/member-management";
import { checkMembershipAccess } from "@/server/membership-service";
import { GYM_ID } from "@/server/identity";
import type { z } from "zod";

type MembershipPassRecord = {
  _id: ObjectId;
  gymId: string;
  memberUserId: string;
  memberProfileId: ObjectId;
  tokenHash: string;
  encryptedToken: string;
  iv: string;
  authTag: string;
  expiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type MemberProfileRecord = {
  _id: ObjectId;
  gymId: string;
  userId: string;
  memberNumber: string;
  fullName: string;
};

type MemberRoleRecord = {
  gymId: string;
  userId: string;
  role: string;
  suspendedAt?: Date;
};

type AttendanceRecord = {
  _id: ObjectId;
  gymId: string;
  memberUserId: string;
  memberProfileId: ObjectId;
  memberName: string;
  memberNumber: string;
  subscriptionId: ObjectId;
  planName: string;
  checkedInAt: Date;
  checkInDate: string;
  checkedInByUserId: string;
  checkedInByName: string;
  source: "qr" | "manual";
  facilityId?: string;
  passId?: ObjectId;
};

export type AttendanceHistoryEntry = {
  checkInDate: string;
  checkedInAt: string;
};

export type AttendanceDirectoryEntry = {
  id: string;
  memberName: string;
  memberNumber: string;
  planName: string;
  checkInDate: string;
  checkedInAt: string;
  checkedInBy: string;
  source: AttendanceRecord["source"];
};

export type AttendanceDirectory = {
  date: string;
  page: number;
  pageSize: number;
  total: number;
  records: AttendanceDirectoryEntry[];
};

export type StaffMemberAttendanceEntry = {
  id: string;
  checkInDate: string;
  checkedInAt: string;
  planName: string;
  checkedInBy: string;
  source: AttendanceRecord["source"];
};

export type MemberPassView = {
  passCode: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
};

export type AttendanceCheckInResult =
  | {
      status: "checked_in" | "already_checked_in";
      eligible: true;
      member: { fullName: string; memberNumber: string };
      planName: string;
      expiresAt: string | null;
      attendance: AttendanceDirectoryEntry;
    }
  | {
      status: "denied";
      eligible: false;
      reason: string;
      member: { fullName: string; memberNumber: string } | null;
    };

export class MembershipPassNotFoundError extends Error {
  constructor() {
    super("The membership pass is not valid.");
    this.name = "MembershipPassNotFoundError";
  }
}

type PassKeys = { encryption: Buffer; digest: Buffer };
const MEMBER_PASS_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function getPassKeys(): PassKeys {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 characters to issue membership passes.");
  }
  return {
    encryption: createHmac("sha256", secret)
      .update(`${GYM_ID}\0ahmed-fitness-membership-pass-encryption-v1`)
      .digest(),
    digest: createHmac("sha256", secret)
      .update(`${GYM_ID}\0ahmed-fitness-membership-pass-digest-v1`)
      .digest(),
  };
}

function hashPassToken(token: string, key: Buffer): string {
  return createHmac("sha256", key).update(token, "utf8").digest("hex");
}

function encryptPassToken(token: string, key: Buffer): Pick<
  MembershipPassRecord,
  "encryptedToken" | "iv" | "authTag"
> {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encryptedToken = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return {
    encryptedToken: encryptedToken.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

function decryptPassToken(pass: MembershipPassRecord, key: Buffer): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(pass.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(pass.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(pass.encryptedToken, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function tryDecryptPassToken(pass: MembershipPassRecord, key: Buffer): string | null {
  try {
    return decryptPassToken(pass, key);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Unsupported state or unable to authenticate data"
    ) {
      return null;
    }
    throw error;
  }
}

function makePassCode(token: string): string {
  return `AFM1.${token}`;
}

function assertMember(actor: AuthActor): void {
  if (actor.role !== "Member") throw new Error("Member access is required.");
}

function assertAttendanceStaff(actor: AuthActor): void {
  if (
    !["Owner", "Administrator", "Reception"].includes(actor.role) ||
    !hasPermission(actor, "attendance:verify")
  ) {
    throw new Error("You do not have permission to verify attendance.");
  }
}

export function getConfiguredAttendanceFacilityId(): string | undefined {
  const facilityId = process.env.GYM_FACILITY_ID?.trim();
  if (!facilityId) return undefined;
  if (facilityId.length > 80) {
    throw new Error("GYM_FACILITY_ID must not exceed 80 characters.");
  }
  return facilityId;
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function dateKeyInGymTimezone(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function getAttendanceDateKey(at = new Date()): string {
  if (!Number.isFinite(at.getTime())) throw new RangeError("A valid attendance date is required.");
  return dateKeyInGymTimezone(at);
}

function attendanceView(record: AttendanceRecord): AttendanceDirectoryEntry {
  return {
    id: record._id.toHexString(),
    memberName: record.memberName,
    memberNumber: record.memberNumber,
    planName: record.planName,
    checkInDate: record.checkInDate,
    checkedInAt: record.checkedInAt.toISOString(),
    checkedInBy: record.checkedInByName,
    source: record.source,
  };
}

async function getMemberProfile(
  db: Db,
  memberUserId: string,
): Promise<MemberProfileRecord | null> {
  return db.collection<MemberProfileRecord>("memberProfiles").findOne({
    gymId: GYM_ID,
    userId: memberUserId,
  });
}

async function getMemberRole(
  db: Db,
  memberUserId: string,
): Promise<MemberRoleRecord | null> {
  return db.collection<MemberRoleRecord>("roleAssignments").findOne({
    gymId: GYM_ID,
    userId: memberUserId,
    role: "Member",
  });
}

function isPassActive(pass: MembershipPassRecord, now: Date): boolean {
  return (
    pass.expiresAt instanceof Date &&
    Number.isFinite(pass.expiresAt.getTime()) &&
    pass.expiresAt.getTime() > now.getTime()
  );
}

function passView(
  pass: MembershipPassRecord,
  key: Buffer,
  now: Date,
): MemberPassView {
  const token = isPassActive(pass, now) ? tryDecryptPassToken(pass, key) : null;
  return {
    passCode: token ? makePassCode(token) : null,
    updatedAt: pass.updatedAt.toISOString(),
    expiresAt:
      pass.expiresAt instanceof Date && Number.isFinite(pass.expiresAt.getTime())
        ? pass.expiresAt.toISOString()
        : null,
  };
}

export async function getMemberMembershipPass(
  actor: AuthActor,
  db?: Db,
): Promise<MemberPassView> {
  assertMember(actor);
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "attendance");
  const pass = await database.collection<MembershipPassRecord>("membershipPasses").findOne({
    gymId: GYM_ID,
    memberUserId: actor.userId,
  });
  if (!pass) return { passCode: null, updatedAt: null, expiresAt: null };
  const keys = getPassKeys();
  return passView(pass, keys.encryption, new Date());
}

export async function issueOrRotateMemberPass(
  actor: AuthActor,
  rotate: boolean,
  db?: Db,
): Promise<MemberPassView> {
  assertMember(actor);
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "attendance");
  const keys = getPassKeys();
  const role = await getMemberRole(database, actor.userId);
  if (!role || role.suspendedAt) throw new Error("An active member account is required.");
  const profile = await ensureMemberProfile(actor.userId, actor.userId, database);
  if (!(profile._id instanceof ObjectId)) {
    throw new Error("The member profile identifier is unavailable.");
  }
  const passes = database.collection<MembershipPassRecord>("membershipPasses");
  const filter = { gymId: GYM_ID, memberUserId: actor.userId };
  const current = await passes.findOne(filter);
  const now = new Date();
  if (current && !rotate && isPassActive(current, now)) {
    const currentView = passView(current, keys.encryption, now);
    if (currentView.passCode) return currentView;
  }
  const token = randomBytes(32).toString("base64url");
  const passFields = {
    tokenHash: hashPassToken(token, keys.digest),
    ...encryptPassToken(token, keys.encryption),
    expiresAt: new Date(now.getTime() + MEMBER_PASS_TTL_MS),
    updatedAt: now,
  };

  if (current) {
    const updated = await passes.findOneAndUpdate(
      { ...filter, tokenHash: current.tokenHash },
      { $set: passFields },
      { returnDocument: "after" },
    );
    if (updated) return passView(updated, keys.encryption, now);
    const latest = await passes.findOne(filter);
    if (latest) return passView(latest, keys.encryption, new Date());
    throw new Error("The membership pass could not be rotated.");
  }

  const created: MembershipPassRecord = {
    _id: new ObjectId(),
    gymId: GYM_ID,
    memberUserId: actor.userId,
    memberProfileId: profile._id,
    ...passFields,
    createdAt: now,
  };
  try {
    await passes.insertOne(created);
    return passView(created, keys.encryption, now);
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const racedPass = await passes.findOne(filter);
    if (!racedPass) throw error;
    return passView(racedPass, keys.encryption, new Date());
  }
}

export async function getMemberAttendanceHistory(
  actor: AuthActor,
  db?: Db,
): Promise<AttendanceHistoryEntry[]> {
  assertMember(actor);
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "attendance");
  const records = await database
    .collection<AttendanceRecord>("attendanceRecords")
    .find({ gymId: GYM_ID, memberUserId: actor.userId })
    .sort({ checkedInAt: -1 })
    .limit(50)
    .toArray();
  return records.map((record) => ({
    checkInDate: record.checkInDate,
    checkedInAt: record.checkedInAt.toISOString(),
  }));
}

export async function getMemberAttendanceHistoryForStaff(
  actor: AuthActor,
  memberUserId: string,
  db?: Db,
): Promise<StaffMemberAttendanceEntry[]> {
  assertAttendanceStaff(actor);
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "attendance");
  const records = await database
    .collection<AttendanceRecord>("attendanceRecords")
    .find({ gymId: GYM_ID, memberUserId })
    .sort({ checkedInAt: -1 })
    .limit(50)
    .toArray();
  return records.map((record) => ({
    id: record._id.toHexString(),
    checkInDate: record.checkInDate,
    checkedInAt: record.checkedInAt.toISOString(),
    planName: record.planName,
    checkedInBy: record.checkedInByName,
    source: record.source,
  }));
}

export async function getAttendanceDirectory(
  actor: AuthActor,
  query: z.infer<typeof attendanceDirectoryQuerySchema>,
  db?: Db,
): Promise<AttendanceDirectory> {
  assertAttendanceStaff(actor);
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "attendance");
  const date = query.date ?? getAttendanceDateKey();
  const filter = { gymId: GYM_ID, checkInDate: date };
  const collection = database.collection<AttendanceRecord>("attendanceRecords");
  const [records, total] = await Promise.all([
    collection
      .find(filter)
      .sort({ checkedInAt: -1 })
      .skip((query.page - 1) * query.pageSize)
      .limit(query.pageSize)
      .toArray(),
    collection.countDocuments(filter),
  ]);
  return {
    date,
    page: query.page,
    pageSize: query.pageSize,
    total,
    records: records.map(attendanceView),
  };
}

async function checkInMember(
  actor: AuthActor,
  memberUserId: string,
  source: AttendanceRecord["source"],
  facilityId: string | undefined,
  passId: ObjectId | undefined,
  db: Db,
): Promise<AttendanceCheckInResult> {
  const [role, profile] = await Promise.all([
    getMemberRole(db, memberUserId),
    getMemberProfile(db, memberUserId),
  ]);
  if (!role || !profile) {
    return { status: "denied", eligible: false, reason: "member_not_found", member: null };
  }
  const member = { fullName: profile.fullName, memberNumber: profile.memberNumber };
  if (role.suspendedAt) {
    return { status: "denied", eligible: false, reason: "account_suspended", member };
  }

  const access = await checkMembershipAccess({ memberUserId, facilityId }, db);
  if (!access.eligible) {
    return {
      status: "denied",
      eligible: false,
      reason: access.reason,
      member,
    };
  }
  if (!access.subscriptionId || !access.planName || !access.expiresAt) {
    throw new Error("Membership eligibility returned incomplete active-subscription details.");
  }

  const checkedInAt = new Date();
  const checkInDate = dateKeyInGymTimezone(checkedInAt);
  const record: AttendanceRecord = {
    _id: new ObjectId(),
    gymId: GYM_ID,
    memberUserId,
    memberProfileId: profile._id,
    memberName: profile.fullName,
    memberNumber: profile.memberNumber,
    subscriptionId: new ObjectId(access.subscriptionId),
    planName: access.planName,
    checkedInAt,
    checkInDate,
    checkedInByUserId: actor.userId,
    checkedInByName: actor.name,
    source,
    ...(facilityId ? { facilityId } : {}),
    ...(passId ? { passId } : {}),
  };
  const attendance = db.collection<AttendanceRecord>("attendanceRecords");
  try {
    await attendance.insertOne(record);
    return {
      status: "checked_in",
      eligible: true,
      member,
      planName: access.planName,
      expiresAt: access.expiresAt,
      attendance: attendanceView(record),
    };
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const existing = await attendance.findOne({ gymId: GYM_ID, memberUserId, checkInDate });
    if (!existing) throw error;
    return {
      status: "already_checked_in",
      eligible: true,
      member,
      planName: access.planName,
      expiresAt: access.expiresAt,
      attendance: attendanceView(existing),
    };
  }
}

export async function checkInWithMembershipPass(
  actor: AuthActor,
  input: { passCode: string; facilityId?: string },
  db?: Db,
): Promise<AttendanceCheckInResult> {
  assertAttendanceStaff(actor);
  const passCode = membershipPassCodeSchema.parse(input.passCode);
  const token = passCode.slice("AFM1.".length);
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "attendance");
  const keys = getPassKeys();
  const pass = await database.collection<MembershipPassRecord>("membershipPasses").findOne({
    gymId: GYM_ID,
    tokenHash: hashPassToken(token, keys.digest),
  });
  if (!pass || !isPassActive(pass, new Date())) {
    throw new MembershipPassNotFoundError();
  }
  return checkInMember(
    actor,
    pass.memberUserId,
    "qr",
    input.facilityId,
    pass._id,
    database,
  );
}

export async function checkInMemberByNumber(
  actor: AuthActor,
  input: { memberNumber: string; facilityId?: string },
  db?: Db,
): Promise<AttendanceCheckInResult> {
  assertAttendanceStaff(actor);
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "attendance");
  const profile = await database.collection<MemberProfileRecord>("memberProfiles").findOne({
    gymId: GYM_ID,
    memberNumber: input.memberNumber,
  });
  if (!profile) {
    return { status: "denied", eligible: false, reason: "member_not_found", member: null };
  }
  return checkInMember(
    actor,
    profile.userId,
    "manual",
    input.facilityId,
    undefined,
    database,
  );
}
