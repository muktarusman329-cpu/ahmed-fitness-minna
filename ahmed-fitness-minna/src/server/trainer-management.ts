import "server-only";
import type { Document, Db, ObjectId } from "mongodb";
import {
  trainerProfileInputSchema,
  type TrainerProfileInput,
} from "@/config/people-schema";
import { getDb } from "@/lib/mongodb";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import { ensurePeopleIndexes } from "@/server/member-management";
import {
  GYM_ID,
  type RoleAssignment,
  type TrainerAssignment,
  writeAuditEntry,
} from "@/server/identity";

type AuthUserRecord = {
  name: string;
  email: string;
  emailVerified?: boolean;
  createdAt?: Date;
};

type TrainerProfileRecord = TrainerProfileInput & {
  _id?: ObjectId;
  gymId: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
};

type TrainerAggregateRow = {
  userId: string;
  suspendedAt?: Date;
  assignedAt?: Date;
  authUser: AuthUserRecord;
  profile?: TrainerProfileRecord | null;
};

type TrainerMemberAggregateRow = {
  userId: string;
  assignedAt: Date;
  memberNumber: string;
  fullName: string;
};

type TrainerMemberCandidateRow = Omit<TrainerMemberAggregateRow, "assignedAt">;

export type TrainerDirectoryEntry = {
  userId: string;
  name: string;
  email: string;
  accountStatus: "active" | "suspended" | "unverified";
  hasProfile: boolean;
  profile: TrainerProfileInput | null;
  assignedMemberCount: number;
};

export type TrainerWorkspaceView = {
  profile: {
    configured: boolean;
    title?: string;
    bio?: string;
    phone?: string;
    qualifications?: string[];
    specialties?: string[];
    availability?: AvailabilitySlotView[];
    profilePhotoPath?: string;
  };
  assignedMembers: Array<{
    userId: string;
    memberNumber: string;
    fullName: string;
    assignedAt: string;
  }>;
};

type AvailabilitySlotView = {
  dayOfWeek: number;
  start: string;
  end: string;
};

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function trainerProfiles(db: Db) {
  return db.collection<TrainerProfileRecord>("trainerProfiles");
}

function joinedUserStages(): Document[] {
  return [
    {
      $lookup: {
        from: "user",
        let: { linkedUserId: "$userId" },
        pipeline: [
          {
            $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$linkedUserId"] } },
          },
          { $project: { _id: 0, name: 1, email: 1, emailVerified: 1, createdAt: 1 } },
        ],
        as: "authUser",
      },
    },
    { $unwind: "$authUser" },
    {
      $lookup: {
        from: "trainerProfiles",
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

export async function getTrainerDirectory(
  actor: AuthActor,
  search: string,
  db?: Db,
): Promise<TrainerDirectoryEntry[]> {
  if (
    !["Owner", "Administrator"].includes(actor.role) ||
    !hasPermission(actor, "trainers:read")
  ) {
    throw new Error("You do not have permission to view trainers.");
  }
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  const pipeline: Document[] = [
    { $match: { gymId: GYM_ID, role: "Trainer" } },
    ...joinedUserStages(),
  ];
  const escapedSearch = escapeRegex(search.trim());
  if (escapedSearch) {
    const expression = new RegExp(escapedSearch, "i");
    pipeline.push({
      $match: {
        $or: [
          { "authUser.name": expression },
          { "authUser.email": expression },
          { "profile.title": expression },
          { "profile.specialties": expression },
        ],
      },
    });
  }
  pipeline.push(
    { $sort: { assignedAt: -1, userId: 1 } },
    { $limit: 100 },
    {
      $lookup: {
        from: "trainerAssignments",
        let: { trainerId: "$userId" },
        pipeline: [
          { $match: { gymId: GYM_ID, active: true, $expr: { $eq: ["$trainerUserId", "$$trainerId"] } } },
          { $count: "count" },
        ],
        as: "assignmentCount",
      },
    },
    {
      $project: {
        _id: 0,
        userId: 1,
        suspendedAt: 1,
        authUser: 1,
        profile: 1,
        assignmentCount: { $ifNull: [{ $arrayElemAt: ["$assignmentCount.count", 0] }, 0] },
      },
    },
  );
  const rows = await database
    .collection<RoleAssignment>("roleAssignments")
    .aggregate<TrainerAggregateRow & { assignmentCount: number }>(pipeline)
    .toArray();
  return rows.map((row) => ({
    userId: row.userId,
    name: row.authUser.name,
    email: row.authUser.email,
    accountStatus: row.suspendedAt ? "suspended" : row.authUser.emailVerified ? "active" : "unverified",
    hasProfile: Boolean(row.profile),
    profile: row.profile
      ? {
          title: row.profile.title,
          bio: row.profile.bio,
          phone: row.profile.phone,
          qualifications: row.profile.qualifications,
          specialties: row.profile.specialties,
          availability: row.profile.availability,
          profilePhotoPath: row.profile.profilePhotoPath,
          active: row.profile.active,
        }
      : null,
    assignedMemberCount: row.assignmentCount,
  }));
}

export async function createTrainerProfile(
  actor: AuthActor,
  trainerUserId: string,
  input: unknown,
  db?: Db,
): Promise<void> {
  if (!hasPermission(actor, "trainers:write")) {
    throw new Error("You do not have permission to manage trainers.");
  }
  const parsed = trainerProfileInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Review the trainer profile fields and try again.");
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  const roleAssignment = await database
    .collection<RoleAssignment>("roleAssignments")
    .findOne({
      gymId: GYM_ID,
      userId: trainerUserId,
      role: "Trainer",
      suspendedAt: { $exists: false },
    });
  if (!roleAssignment) throw new Error("Choose an existing trainer staff account.");
  const user = await database.collection<AuthUserRecord>("user").aggregate<AuthUserRecord>([
    {
      $match: {
        $expr: { $eq: [{ $toString: "$_id" }, trainerUserId] },
      },
    },
    { $project: { _id: 0, name: 1, email: 1, emailVerified: 1, createdAt: 1 } },
    { $limit: 1 },
  ]).next();
  if (!user) throw new Error("The trainer authentication account could not be found.");

  const now = new Date();
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: trainerUserId,
      action: "trainer.profile.create.attempted",
      changedSections: Object.keys(parsed.data),
    },
    database,
  );
  try {
    await trainerProfiles(database).insertOne({
      ...parsed.data,
      gymId: GYM_ID,
      userId: trainerUserId,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    });
  } catch (error) {
    try {
      await writeAuditEntry(
        {
          actorUserId: actor.userId,
          targetUserId: trainerUserId,
          action: "trainer.profile.create.failed",
          changedSections: Object.keys(parsed.data),
        },
        database,
      );
    } catch (auditError) {
      console.error(
        "Trainer profile creation failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    if (isDuplicateKey(error)) throw new Error("A trainer profile already exists for this account.");
    throw error;
  }
  try {
    await writeAuditEntry(
      {
        actorUserId: actor.userId,
        targetUserId: trainerUserId,
        action: "trainer.profile.create.succeeded",
        changedSections: Object.keys(parsed.data),
      },
      database,
    );
  } catch (error) {
    console.error(
      "Trainer profile creation success audit could not be written:",
      error instanceof Error ? error.name : "UnknownError",
    );
  }
}

export async function updateTrainerProfile(
  actor: AuthActor,
  trainerUserId: string,
  input: unknown,
  db?: Db,
): Promise<void> {
  if (!hasPermission(actor, "trainers:write")) {
    throw new Error("You do not have permission to manage trainers.");
  }
  const parsed = trainerProfileInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Review the trainer profile fields and try again.");
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: trainerUserId,
      action: "trainer.profile.update.attempted",
      changedSections: Object.keys(parsed.data),
    },
    database,
  );
  let result;
  try {
    result = await trainerProfiles(database).updateOne(
      { gymId: GYM_ID, userId: trainerUserId },
      { $set: { ...parsed.data, updatedAt: new Date() } },
    );
  } catch (error) {
    try {
      await writeAuditEntry(
        {
          actorUserId: actor.userId,
          targetUserId: trainerUserId,
          action: "trainer.profile.update.failed",
          changedSections: Object.keys(parsed.data),
        },
        database,
      );
    } catch (auditError) {
      console.error(
        "Trainer profile update failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw error;
  }
  if (!result.matchedCount) throw new Error("The trainer profile could not be found.");
  try {
    await writeAuditEntry(
      {
        actorUserId: actor.userId,
        targetUserId: trainerUserId,
        action: "trainer.profile.update.succeeded",
        changedSections: Object.keys(parsed.data),
      },
      database,
    );
  } catch (error) {
    console.error(
      "Trainer profile update success audit could not be written:",
      error instanceof Error ? error.name : "UnknownError",
    );
  }
}

export async function getTrainerWorkspace(
  actor: AuthActor,
  db?: Db,
): Promise<TrainerWorkspaceView> {
  if (actor.role !== "Trainer") throw new Error("Trainer access is required.");
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  const profile = await trainerProfiles(database).findOne({
    gymId: GYM_ID,
    userId: actor.userId,
    active: true,
  });
  if (!profile) {
    return {
      profile: { configured: false },
      assignedMembers: [],
    };
  }

  const pipeline: Document[] = [
    { $match: { gymId: GYM_ID, trainerUserId: actor.userId, active: true } },
    {
      $lookup: {
        from: "roleAssignments",
        let: { memberId: "$memberUserId" },
        pipeline: [
          {
            $match: {
              gymId: GYM_ID,
              role: "Member",
              suspendedAt: { $exists: false },
              $expr: { $eq: ["$userId", "$$memberId"] },
            },
          },
          { $project: { _id: 0, userId: 1 } },
        ],
        as: "memberAssignment",
      },
    },
    { $unwind: "$memberAssignment" },
    {
      $lookup: {
        from: "user",
        let: { memberId: "$memberUserId" },
        pipeline: [
          {
            $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$memberId"] } },
          },
          { $project: { _id: 0, name: 1, email: 1 } },
        ],
        as: "authUser",
      },
    },
    { $unwind: "$authUser" },
    {
      $lookup: {
        from: "memberProfiles",
        let: { memberId: "$memberUserId" },
        pipeline: [
          {
            $match: {
              gymId: GYM_ID,
              $expr: { $eq: ["$userId", "$$memberId"] },
            },
          },
          { $project: { _id: 0, memberNumber: 1, fullName: 1 } },
        ],
        as: "profile",
      },
    },
    { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
    { $sort: { assignedAt: -1, memberUserId: 1 } },
    { $limit: 100 },
    {
      $project: {
        _id: 0,
        userId: "$memberUserId",
        memberNumber: { $ifNull: ["$profile.memberNumber", ""] },
        fullName: { $ifNull: ["$profile.fullName", "$authUser.name"] },
        assignedAt: 1,
      },
    },
  ];
  const assignedMembers = await database
    .collection<TrainerAssignment>("trainerAssignments")
    .aggregate<TrainerMemberAggregateRow>(pipeline)
    .toArray();

  return {
    profile: {
      configured: true,
      title: profile.title,
      bio: profile.bio,
      phone: profile.phone,
      qualifications: profile.qualifications,
      specialties: profile.specialties,
      availability: profile.availability,
      profilePhotoPath: profile.profilePhotoPath,
    },
    assignedMembers: assignedMembers.map((member) => ({
      userId: member.userId,
      memberNumber: member.memberNumber,
      fullName: member.fullName,
      assignedAt: member.assignedAt.toISOString(),
    })),
  };
}

export async function addTrainerAssignment(
  actor: AuthActor,
  trainerUserId: string,
  memberUserId: string,
  db?: Db,
): Promise<void> {
  if (!hasPermission(actor, "assignments:manage")) {
    throw new Error("You do not have permission to manage trainer assignments.");
  }
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: memberUserId,
    action: "trainer.assignment.add.attempted",
    requestedRole: "Trainer",
  }, database);
  try {
    const [trainer, profile, member] = await Promise.all([
      database.collection<RoleAssignment>("roleAssignments").findOne({
        gymId: GYM_ID,
        userId: trainerUserId,
        role: "Trainer",
        suspendedAt: { $exists: false },
      }),
      trainerProfiles(database).findOne({ gymId: GYM_ID, userId: trainerUserId, active: true }),
      database.collection<RoleAssignment>("roleAssignments").findOne({
        gymId: GYM_ID,
        userId: memberUserId,
        role: "Member",
        suspendedAt: { $exists: false },
      }),
    ]);
    if (!trainer || !profile) throw new Error("Choose an active trainer with a profile.");
    if (!member) throw new Error("Choose an active member account.");

    const now = new Date();
    await database.collection<TrainerAssignment>("trainerAssignments").updateOne(
      { gymId: GYM_ID, trainerUserId, memberUserId },
      {
        $set: { active: true, assignedBy: actor.userId, updatedAt: now },
        $setOnInsert: { gymId: GYM_ID, trainerUserId, memberUserId, assignedAt: now },
        $unset: { removedAt: "", removedBy: "" },
      },
      { upsert: true },
    );
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: memberUserId,
      action: "trainer.assignment.added",
      requestedRole: "Trainer",
    }, database);
  } catch (error) {
    try {
      await writeAuditEntry({
        actorUserId: actor.userId,
        targetUserId: memberUserId,
        action: "trainer.assignment.add.failed",
        requestedRole: "Trainer",
      }, database);
    } catch (auditError) {
      console.error(
        "Trainer assignment failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw error;
  }
}

export async function removeTrainerAssignment(
  actor: AuthActor,
  trainerUserId: string,
  memberUserId: string,
  db?: Db,
): Promise<void> {
  if (!hasPermission(actor, "assignments:manage")) {
    throw new Error("You do not have permission to manage trainer assignments.");
  }
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: memberUserId,
    action: "trainer.assignment.remove.attempted",
    requestedRole: "Trainer",
  }, database);
  try {
    const removedAt = new Date();
    const result = await database.collection<TrainerAssignment>("trainerAssignments").updateOne(
      { gymId: GYM_ID, trainerUserId, memberUserId, active: true },
      {
        $set: {
          active: false,
          removedAt,
          removedBy: actor.userId,
          updatedAt: removedAt,
        },
      },
    );
    if (!result.matchedCount) throw new Error("The active trainer assignment could not be found.");
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: memberUserId,
      action: "trainer.assignment.removed",
      requestedRole: "Trainer",
    }, database);
  } catch (error) {
    try {
      await writeAuditEntry({
        actorUserId: actor.userId,
        targetUserId: memberUserId,
        action: "trainer.assignment.remove.failed",
        requestedRole: "Trainer",
      }, database);
    } catch (auditError) {
      console.error(
        "Trainer assignment removal failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw error;
  }
}

export async function getTrainerAssignments(
  actor: AuthActor,
  trainerUserId: string,
  search = "",
  db?: Db,
): Promise<{ assignments: Record<string, unknown>[]; candidates: Record<string, unknown>[] }> {
  if (!hasPermission(actor, "assignments:manage") || !hasPermission(actor, "members:read")) {
    throw new Error("You do not have permission to manage trainer assignments.");
  }
  const database = db ?? (await getDb());
  await ensurePeopleIndexes(database);
  const trainer = await database.collection<RoleAssignment>("roleAssignments").findOne({
    gymId: GYM_ID,
    userId: trainerUserId,
    role: "Trainer",
  });
  if (!trainer) throw new Error("The trainer account could not be found.");

  const assignments = await database
    .collection<TrainerAssignment>("trainerAssignments")
    .aggregate<TrainerMemberAggregateRow>([
      { $match: { gymId: GYM_ID, trainerUserId, active: true } },
      {
        $lookup: {
          from: "roleAssignments",
          let: { memberId: "$memberUserId" },
          pipeline: [
            {
              $match: {
                gymId: GYM_ID,
                role: "Member",
                $expr: { $eq: ["$userId", "$$memberId"] },
              },
            },
          ],
          as: "memberAssignment",
        },
      },
      { $unwind: "$memberAssignment" },
      {
        $lookup: {
          from: "user",
          let: { memberId: "$memberUserId" },
          pipeline: [
            { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$memberId"] } } },
            { $project: { _id: 0, name: 1 } },
          ],
          as: "authUser",
        },
      },
      { $unwind: "$authUser" },
      {
        $lookup: {
          from: "memberProfiles",
          let: { memberId: "$memberUserId" },
          pipeline: [
            {
              $match: {
                gymId: GYM_ID,
                $expr: { $eq: ["$userId", "$$memberId"] },
              },
            },
            { $project: { _id: 0, memberNumber: 1, fullName: 1 } },
          ],
          as: "profile",
        },
      },
      { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
      { $sort: { assignedAt: -1 } },
      {
        $project: {
          _id: 0,
          userId: "$memberUserId",
          memberNumber: { $ifNull: ["$profile.memberNumber", ""] },
          fullName: { $ifNull: ["$profile.fullName", "$authUser.name"] },
          assignedAt: 1,
        },
      },
    ])
    .toArray();

  const assignedIds = assignments.map((entry) => entry.userId);
  const escapedSearch = escapeRegex(search.trim());
  const expression = escapedSearch ? new RegExp(escapedSearch, "i") : null;
  // Email is private member data. Searching by email is only allowed for actors
  // who can already read private member fields; everyone else can still search
  // by name and member number.
  const canSearchByEmail = hasPermission(actor, "members:private:read");
  const candidatePipeline: Document[] = [
    { $match: { gymId: GYM_ID, role: "Member", suspendedAt: { $exists: false } } },
    ...memberJoinStagesForCandidates(),
  ];
  if (expression) {
    candidatePipeline.push({
      $match: {
        $or: [
          { "authUser.name": expression },
          ...(canSearchByEmail ? [{ "authUser.email": expression }] : []),
          { "profile.memberNumber": expression },
        ],
      },
    });
  }
  candidatePipeline.push(
    { $match: { userId: { $nin: assignedIds } } },
    { $sort: { assignedAt: -1, userId: 1 } },
    { $limit: 50 },
    {
      $project: {
        _id: 0,
        userId: 1,
        memberNumber: { $ifNull: ["$profile.memberNumber", ""] },
        fullName: { $ifNull: ["$profile.fullName", "$authUser.name"] },
      },
    },
  );
  const candidates = await database
    .collection<RoleAssignment>("roleAssignments")
    .aggregate<TrainerMemberCandidateRow>(candidatePipeline)
    .toArray();

  return {
    assignments: assignments.map((entry) => ({
      userId: entry.userId,
      memberNumber: entry.memberNumber,
      fullName: entry.fullName,
      assignedAt: entry.assignedAt.toISOString(),
    })),
    candidates: candidates.map((entry) => ({
      userId: entry.userId,
      memberNumber: entry.memberNumber,
      fullName: entry.fullName,
    })),
  };
}

function memberJoinStagesForCandidates(): Document[] {
  return [
    {
      $lookup: {
        from: "user",
        let: { linkedUserId: "$userId" },
        pipeline: [
          { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$linkedUserId"] } } },
          { $project: { _id: 0, name: 1, email: 1 } },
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
          { $project: { _id: 0, memberNumber: 1, fullName: 1 } },
        ],
        as: "profile",
      },
    },
    { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
  ];
}
