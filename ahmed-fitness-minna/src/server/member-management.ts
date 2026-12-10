import "server-only";
import { ObjectId, type Db, type Document } from "mongodb";
import {
  memberDirectoryQuerySchema,
  memberProfilePatchSchema,
  memberProfileInputSchema,
  type MemberProfileInput,
} from "@/config/people-schema";
import { canAccessMember, type AuthActor } from "@/server/authz";
import { hasPermission } from "@/lib/authorization";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import {
  ensureIdentityIndexes,
  GYM_ID,
  setAccountSuspension,
  type RoleAssignment,
  writeAuditEntry,
} from "@/server/identity";

type AuthUserRecord = {
  _id: ObjectId | string;
  name: string;
  email: string;
  emailVerified?: boolean;
  createdAt?: Date;
};

type MemberProfileRecord = MemberProfileInput & {
  _id?: ObjectId;
  gymId: string;
  userId: string;
  memberNumber: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
};

type MemberCounter = {
  _id: string;
  value: number;
  createdAt: Date;
};

type MemberAggregateRow = {
  userId: string;
  suspendedAt?: Date;
  assignedAt?: Date;
  authUser: {
    name: string;
    email: string;
    emailVerified: boolean;
    createdAt: Date;
  };
  profile?: MemberProfileRecord | null;
};

export type MemberDirectoryEntry = {
  userId: string;
  memberNumber: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  accountStatus: "suspended" | "active" | "unverified";
  registeredAt: string;
  membershipStatus: "none" | "pending" | "active" | "expired" | "suspended" | "cancelled" | "failed";
};

export type MemberProfileView = MemberDirectoryEntry & {
  dateOfBirth: string | null;
  address: string | null;
  emergencyContact: MemberProfileInput["emergencyContact"] | null;
  profilePhotoPath: string | null;
  recentActivity: Array<{ action: string; occurredAt: string }> | null;
};

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function authUserIdFilter(userId: string): ObjectId | string {
  return /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function asDate(value: Date | undefined, fallback = new Date()): Date {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value : fallback;
}

function memberProfiles(db: Db) {
  return db.collection<MemberProfileRecord>("memberProfiles");
}

export async function ensurePeopleIndexes(db?: Db): Promise<void> {
  const database = db ?? (await getDb());
  await ensureIdentityIndexes(database);
  await ensureDatabaseIndexGroup(database, "people");
}

async function getAuthUser(db: Db, userId: string): Promise<AuthUserRecord | null> {
  return db.collection<AuthUserRecord>("user").findOne({
    _id: authUserIdFilter(userId),
  });
}

async function nextMemberNumber(db: Db): Promise<string> {
  const now = new Date();
  const counter = await db.collection<MemberCounter>("memberCounters").findOneAndUpdate(
    { _id: GYM_ID },
    { $inc: { value: 1 }, $setOnInsert: { createdAt: now } },
    { upsert: true, returnDocument: "after" },
  );
  if (!counter || !Number.isSafeInteger(counter.value) || counter.value < 1) {
    throw new Error("Member number generation failed.");
  }
  return `AF-${String(counter.value).padStart(6, "0")}`;
}

function blankMemberProfile(
  user: AuthUserRecord,
  userId: string,
  memberNumber: string,
  createdBy: string,
  now: Date,
): MemberProfileRecord {
  return {
    gymId: GYM_ID,
    userId,
    memberNumber,
    fullName: user.name,
    phone: "",
    dateOfBirth: "",
    address: "",
    emergencyContact: { name: "", relationship: "", phone: "" },
    profilePhotoPath: "",
    createdAt: asDate(user.createdAt, now),
    updatedAt: now,
    createdBy,
  };
}

export async function ensureMemberProfile(
  userId: string,
  createdBy: string,
  db?: Db,
): Promise<MemberProfileRecord> {
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  const assignments = database.collection<RoleAssignment>("roleAssignments");
  const assignment = await assignments.findOne({ gymId: GYM_ID, userId, role: "Member" });
  if (!assignment) throw new Error("The account is not an active member account.");

  const profiles = memberProfiles(database);
  const existing = await profiles.findOne({ gymId: GYM_ID, userId });
  if (existing) return existing;

  const user = await getAuthUser(database, userId);
  if (!user) throw new Error("The member authentication account could not be found.");
  const now = new Date();
  const profile = blankMemberProfile(user, userId, await nextMemberNumber(database), createdBy, now);

  try {
    await profiles.insertOne(profile);
    return profile;
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const racedProfile = await profiles.findOne({ gymId: GYM_ID, userId });
    if (racedProfile) return racedProfile;
    throw error;
  }
}

export async function saveMemberProfile(
  userId: string,
  input: MemberProfileInput,
  actorUserId: string,
  db?: Db,
): Promise<MemberProfileRecord> {
  const parsed = memberProfileInputSchema.parse(input);
  const database = db ?? (await getDb());
  await ensureMemberProfile(userId, actorUserId, database);
  const now = new Date();
  const updated = await memberProfiles(database).findOneAndUpdate(
    { gymId: GYM_ID, userId },
    { $set: { ...parsed, updatedAt: now } },
    { returnDocument: "after" },
  );
  if (!updated) throw new Error("The member profile could not be saved.");
  return updated;
}

function publicMemberSummary(
  row: MemberAggregateRow,
  includePrivate: boolean,
  membershipStatus: MemberDirectoryEntry["membershipStatus"] = "none",
): MemberDirectoryEntry {
  const profile = row.profile;
  const accountStatus = row.suspendedAt
    ? "suspended"
    : row.authUser.emailVerified
      ? "active"
      : "unverified";
  return {
    userId: row.userId,
    memberNumber: profile?.memberNumber ?? null,
    fullName: profile?.fullName ?? row.authUser.name,
    email: includePrivate ? row.authUser.email : null,
    phone: includePrivate ? profile?.phone ?? "" : null,
    accountStatus,
    registeredAt: asDate(row.authUser.createdAt).toISOString(),
    membershipStatus,
  };
}

type MembershipStatusAggregate = {
  _id: string;
  status: string;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  cancellationEffectiveAt?: Date | null;
};

async function getMembershipStatuses(
  db: Db,
  memberUserIds: string[],
  at = new Date(),
): Promise<Map<string, MemberDirectoryEntry["membershipStatus"]>> {
  const statuses = new Map<string, MemberDirectoryEntry["membershipStatus"]>();
  if (!memberUserIds.length) return statuses;
  const collection = db.collection("subscriptions");
  const effective = await collection
    .find({
      gymId: GYM_ID,
      memberUserId: { $in: memberUserIds },
      status: { $in: ["active", "cancelled", "suspended"] },
      startsAt: { $lte: at },
      expiresAt: { $gt: at },
    })
    .sort({ createdAt: -1 })
    .toArray();
  for (const record of effective) {
    if (typeof record.memberUserId !== "string" || statuses.has(record.memberUserId)) continue;
    if (
      record.status === "cancelled" &&
      (!(record.cancellationEffectiveAt instanceof Date) || record.cancellationEffectiveAt <= at)
    ) {
      continue;
    }
    if (record.status === "active" || record.status === "cancelled" || record.status === "suspended") {
      statuses.set(record.memberUserId, record.status);
    }
  }

  const latest = await collection
    .aggregate<MembershipStatusAggregate>([
      { $match: { gymId: GYM_ID, memberUserId: { $in: memberUserIds } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$memberUserId",
          status: { $first: "$status" },
          startsAt: { $first: "$startsAt" },
          expiresAt: { $first: "$expiresAt" },
          cancellationEffectiveAt: { $first: "$cancellationEffectiveAt" },
        },
      },
    ])
    .toArray();
  for (const record of latest) {
    if (statuses.has(record._id)) continue;
    if (record.status === "pending") {
      statuses.set(record._id, "pending");
    } else if (record.status === "failed") {
      statuses.set(record._id, "failed");
    } else if (
      record.status === "active" ||
      record.status === "cancelled" ||
      record.status === "suspended"
    ) {
      statuses.set(record._id, record.status);
    } else if (record.status === "expired") {
      statuses.set(record._id, "expired");
    }
  }
  return statuses;
}

function memberJoinStages() {
  return [
    {
      $lookup: {
        from: "user",
        let: { linkedUserId: "$userId" },
        pipeline: [
          {
            $match: {
              $expr: { $eq: [{ $toString: "$_id" }, "$$linkedUserId"] },
            },
          },
          {
            $project: {
              _id: 0,
              name: 1,
              email: 1,
              emailVerified: 1,
              createdAt: 1,
            },
          },
        ],
        as: "authUser",
      },
    },
    { $unwind: "$authUser" },
    {
      $lookup: {
        from: "memberProfiles",
        let: { linkedUserId: "$userId" },
        pipeline: [
          {
            $match: {
              gymId: GYM_ID,
              $expr: { $eq: ["$userId", "$$linkedUserId"] },
            },
          },
        ],
        as: "profile",
      },
    },
    { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
  ];
}

export async function getMemberDirectory(
  actor: AuthActor,
  query: unknown,
  db?: Db,
): Promise<{ members: MemberDirectoryEntry[]; page: number; pageSize: number; total: number }> {
  if (
    !["Owner", "Administrator"].includes(actor.role) ||
    !hasPermission(actor, "members:read")
  ) {
    throw new Error("You do not have permission to view members.");
  }
  const parsedQuery = memberDirectoryQuerySchema.parse(query);
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  const includePrivate = hasPermission(actor, "members:private:read");
  const escapedSearch = escapeRegex(parsedQuery.q);
  const pipeline: Document[] = [
    { $match: { gymId: GYM_ID, role: "Member" } },
    ...memberJoinStages(),
  ];

  if (parsedQuery.status === "suspended") {
    pipeline.push({ $match: { suspendedAt: { $type: "date" } } });
  } else if (parsedQuery.status === "active") {
    pipeline.push({
      $match: { suspendedAt: { $exists: false }, "authUser.emailVerified": true },
    });
  } else if (parsedQuery.status === "unverified") {
    pipeline.push({
      $match: { suspendedAt: { $exists: false }, "authUser.emailVerified": { $ne: true } },
    });
  }

  if (escapedSearch) {
    const expression = new RegExp(escapedSearch, "i");
    pipeline.push({
      $match: {
        $or: [
          { "authUser.name": expression },
          { "profile.fullName": expression },
          { "profile.memberNumber": expression },
            ...(includePrivate
              ? [{ "authUser.email": expression }, { "profile.phone": expression }]
              : []),
        ],
      },
    });
  }

  pipeline.push(
    { $sort: { assignedAt: -1, userId: 1 } },
    {
      $facet: {
        data: [
          { $skip: (parsedQuery.page - 1) * parsedQuery.pageSize },
          { $limit: parsedQuery.pageSize },
          {
            $project: {
              _id: 0,
              userId: 1,
              suspendedAt: 1,
              assignedAt: 1,
              authUser: 1,
              profile: 1,
            },
          },
        ],
        meta: [{ $count: "total" }],
      },
    },
  );

  const [result] = await database
    .collection<RoleAssignment>("roleAssignments")
    .aggregate<{ data: MemberAggregateRow[]; meta: Array<{ total: number }> }>(pipeline)
    .toArray();
  const rows = result?.data ?? [];
  const membershipStatuses = await getMembershipStatuses(
    database,
    rows.map((row) => row.userId),
  );
  const profiles = await Promise.all(
    rows
      .filter((row) => !row.profile)
      .map((row) => ensureMemberProfile(row.userId, actor.userId, database)),
  );
  const createdProfiles = new Map(profiles.map((profile) => [profile.userId, profile]));
  const members = rows.map((row) =>
    publicMemberSummary(
      { ...row, profile: row.profile ?? createdProfiles.get(row.userId) },
      includePrivate,
      membershipStatuses.get(row.userId),
    ),
  );

  return {
    members,
    page: parsedQuery.page,
    pageSize: parsedQuery.pageSize,
    total: result?.meta[0]?.total ?? 0,
  };
}

export async function getMemberProfileForActor(
  actor: AuthActor,
  memberUserId: string,
  db?: Db,
): Promise<MemberProfileView | null> {
  if (!(await canAccessMember(actor, memberUserId))) return null;
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  const assignment = await database
    .collection<RoleAssignment>("roleAssignments")
    .findOne({ gymId: GYM_ID, userId: memberUserId, role: "Member" });
  if (!assignment) return null;

  const [user, profile] = await Promise.all([
    getAuthUser(database, memberUserId),
    ensureMemberProfile(memberUserId, actor.userId, database),
  ]);
  if (!user) return null;

  const includePrivate =
    actor.role === "Member" ||
    hasPermission(actor, "members:private:read");
  const [recentActivity, membershipStatuses] = await Promise.all([
    hasPermission(actor, "audit:read")
      ? database
        .collection<{ action: string; occurredAt: Date }>("auditLogs")
        .find({ gymId: GYM_ID, targetUserId: memberUserId })
        .sort({ occurredAt: -1 })
        .limit(10)
        .project<{ action: string; occurredAt: Date }>({ action: 1, occurredAt: 1 })
        .toArray()
      : Promise.resolve(null),
    getMembershipStatuses(database, [memberUserId]),
  ]);
  return {
    userId: memberUserId,
    memberNumber: profile.memberNumber,
    fullName: profile.fullName,
    email: includePrivate ? user.email : null,
    phone: includePrivate ? profile.phone : null,
    dateOfBirth: includePrivate ? profile.dateOfBirth : null,
    address: includePrivate ? profile.address : null,
    emergencyContact: includePrivate ? profile.emergencyContact : null,
    profilePhotoPath: includePrivate ? profile.profilePhotoPath : null,
    accountStatus: assignment.suspendedAt ? "suspended" : user.emailVerified ? "active" : "unverified",
    membershipStatus: membershipStatuses.get(memberUserId) ?? "none",
    registeredAt: asDate(user.createdAt, profile.createdAt).toISOString(),
    recentActivity: recentActivity?.map((entry) => ({
      action: entry.action,
      occurredAt: entry.occurredAt.toISOString(),
    })) ?? null,
  };
}

export async function updateMemberProfileForActor(
  actor: AuthActor,
  memberUserId: string,
  input: unknown,
  db?: Db,
): Promise<void> {
  const isSelf = actor.role === "Member" && actor.userId === memberUserId;
  if (!isSelf && !hasPermission(actor, "members:update")) {
    throw new Error("You do not have permission to update this member.");
  }
  if (actor.role === "Trainer" && !isSelf && !(await canAccessMember(actor, memberUserId))) {
    throw new Error("The member is not assigned to this trainer.");
  }
  const parsed = memberProfilePatchSchema.safeParse(input);
  if (!parsed.success) throw new Error("Review the member profile fields and try again.");
  if (
    !isSelf &&
    actor.role !== "Owner" &&
    !hasPermission(actor, "members:private:read") &&
    Object.keys(parsed.data).some((field) => field !== "fullName")
  ) {
    throw new Error("Private member-profile permission is required for these fields.");
  }
  const database = db ?? (await getDb());
  const roleAssignment = await database
    .collection<RoleAssignment>("roleAssignments")
    .findOne({ gymId: GYM_ID, userId: memberUserId, role: "Member" });
  if (!roleAssignment) throw new Error("The member account could not be found.");

  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: memberUserId,
    action: "member.profile.update.attempted",
    changedSections: Object.keys(parsed.data),
  }, database);
  try {
  await ensureMemberProfile(memberUserId, actor.userId, database);
  const updated = await memberProfiles(database).updateOne(
    { gymId: GYM_ID, userId: memberUserId },
    { $set: { ...parsed.data, updatedAt: new Date() } },
  );
  if (!updated.matchedCount) throw new Error("The member profile could not be saved.");
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: memberUserId,
      action: "member.profile.update.succeeded",
      changedSections: Object.keys(parsed.data),
    }, database);
  } catch (error) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: memberUserId,
      action: "member.profile.update.failed",
      changedSections: Object.keys(parsed.data),
    }, database);
    throw error;
  }
}

export async function setMemberAccountStatus(
  actor: AuthActor,
  memberUserId: string,
  suspended: boolean,
  db?: Db,
): Promise<void> {
  if (!hasPermission(actor, "members:suspend")) {
    throw new Error("You do not have permission to change member account status.");
  }
  if (actor.userId === memberUserId) {
    throw new Error("You cannot change your own account status.");
  }
  const database = db ?? (await getDb());
  const assignment = await database
    .collection<RoleAssignment>("roleAssignments")
    .findOne({ gymId: GYM_ID, userId: memberUserId, role: "Member" });
  if (!assignment) throw new Error("The member account could not be found.");

  await setAccountSuspension(memberUserId, actor.userId, suspended, database);
}
