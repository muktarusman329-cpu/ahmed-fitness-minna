import "server-only";
import { ObjectId, type Db, type Document } from "mongodb";
import type {
  TrainingAppointmentInput,
  TrainingPlanInput,
  TrainingProgressInput,
} from "@/config/training-schema";
import type { AuthActor } from "@/lib/authorization";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import type {
  TrainingAppointmentStatus,
  TrainingAppointmentView,
  TrainingExercise,
  TrainingMemberOption,
  TrainingPlanStatus,
  TrainingPlanView,
  TrainingProgressView,
} from "@/lib/training";
import { GYM_ID, isTrainerAssignedToMember } from "@/server/identity";
import { getTrainerWorkspace } from "@/server/trainer-management";

type WorkoutPlanRecord = {
  _id?: ObjectId;
  gymId: string;
  trainerUserId: string;
  memberUserId: string;
  title: string;
  goal: string;
  status: TrainingPlanStatus;
  daysPerWeek: number;
  startDate: string;
  endDate: string;
  notes: string;
  exercises: TrainingExercise[];
  createdAt: Date;
  updatedAt: Date;
};

type TrainingAppointmentRecord = {
  _id?: ObjectId;
  gymId: string;
  trainerUserId: string;
  memberUserId: string;
  title: string;
  startsAt: Date;
  durationMinutes: number;
  location: string;
  notes: string;
  status: TrainingAppointmentStatus;
  createdAt: Date;
  updatedAt: Date;
};

type ProgressRecord = {
  _id?: ObjectId;
  gymId: string;
  trainerUserId: string;
  memberUserId: string;
  recordedAt: string;
  weightKg: number | null;
  bodyFatPercent: number | null;
  chestCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
  notes: string;
  createdAt: Date;
};

type PlanAggregateRow = Omit<TrainingPlanView, "createdAt" | "updatedAt"> & {
  createdAt: Date;
  updatedAt: Date;
};

type AppointmentAggregateRow = Omit<TrainingAppointmentView, "createdAt" | "startsAt"> & {
  createdAt: Date;
  startsAt: Date;
};

type ProgressAggregateRow = Omit<TrainingProgressView, "createdAt"> & {
  createdAt: Date;
};

export class TrainingAccessError extends Error {
  constructor(message = "This member is not part of your active assignments.") {
    super(message);
    this.name = "TrainingAccessError";
  }
}

export class TrainingNotFoundError extends Error {
  constructor(message = "This training record could not be found.") {
    super(message);
    this.name = "TrainingNotFoundError";
  }
}

export class TrainingStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrainingStateError";
  }
}

function requireTrainer(actor: AuthActor): void {
  if (actor.role !== "Trainer") throw new TrainingAccessError("Trainer access is required.");
}

function requireMember(actor: AuthActor): void {
  if (actor.role !== "Member") throw new TrainingAccessError("Member access is required.");
}

async function trainingDb(db?: Db): Promise<Db> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "training");
  return database;
}

async function assertTrainerAssigned(
  trainerUserId: string,
  memberUserId: string,
  db: Db,
): Promise<void> {
  const assigned = await isTrainerAssignedToMember(trainerUserId, memberUserId, db);
  if (!assigned) throw new TrainingAccessError();
}

function assignmentStage(trainerUserId: string): Document[] {
  return [
    {
      $lookup: {
        from: "trainerAssignments",
        let: { memberId: "$memberUserId" },
        pipeline: [
          {
            $match: {
              gymId: GYM_ID,
              trainerUserId,
              active: true,
              $expr: { $eq: ["$memberUserId", "$$memberId"] },
            },
          },
          { $project: { _id: 1 } },
        ],
        as: "activeAssignment",
      },
    },
    { $unwind: "$activeAssignment" },
  ];
}

function peopleStages(): Document[] {
  return [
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
        as: "memberProfile",
      },
    },
    { $unwind: { path: "$memberProfile", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: "user",
        let: { memberId: "$memberUserId" },
        pipeline: [
          {
            $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$memberId"] } },
          },
          { $project: { _id: 0, name: 1 } },
        ],
        as: "memberUser",
      },
    },
    { $unwind: { path: "$memberUser", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: "user",
        let: { trainerId: "$trainerUserId" },
        pipeline: [
          {
            $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$trainerId"] } },
          },
          { $project: { _id: 0, name: 1 } },
        ],
        as: "trainerUser",
      },
    },
    { $unwind: { path: "$trainerUser", preserveNullAndEmptyArrays: true } },
  ];
}

function baseProjection(): Document {
  return {
    _id: 0,
    id: { $toString: "$_id" },
    memberUserId: 1,
    memberName: { $ifNull: ["$memberProfile.fullName", "$memberUser.name"] },
    memberNumber: { $ifNull: ["$memberProfile.memberNumber", ""] },
    trainerName: { $ifNull: ["$trainerUser.name", ""] },
  };
}

function planProjection(): Document {
  return {
    ...baseProjection(),
    title: 1,
    goal: { $ifNull: ["$goal", ""] },
    status: 1,
    daysPerWeek: 1,
    startDate: 1,
    endDate: { $ifNull: ["$endDate", ""] },
    notes: { $ifNull: ["$notes", ""] },
    exercises: { $ifNull: ["$exercises", []] },
    createdAt: 1,
    updatedAt: 1,
  };
}

function appointmentProjection(): Document {
  return {
    ...baseProjection(),
    title: 1,
    startsAt: 1,
    durationMinutes: 1,
    location: { $ifNull: ["$location", ""] },
    notes: { $ifNull: ["$notes", ""] },
    status: 1,
    createdAt: 1,
  };
}

function progressProjection(): Document {
  return {
    ...baseProjection(),
    recordedAt: 1,
    weightKg: { $ifNull: ["$weightKg", null] },
    bodyFatPercent: { $ifNull: ["$bodyFatPercent", null] },
    chestCm: { $ifNull: ["$chestCm", null] },
    waistCm: { $ifNull: ["$waistCm", null] },
    hipsCm: { $ifNull: ["$hipsCm", null] },
    notes: { $ifNull: ["$notes", ""] },
    createdAt: 1,
  };
}

function toPlanView(row: PlanAggregateRow): TrainingPlanView {
  return {
    ...row,
    exercises: row.exercises ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAppointmentView(row: AppointmentAggregateRow): TrainingAppointmentView {
  return {
    ...row,
    startsAt: row.startsAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function toProgressView(row: ProgressAggregateRow): TrainingProgressView {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listTrainingMembersForTrainer(
  actor: AuthActor,
  db?: Db,
): Promise<TrainingMemberOption[]> {
  requireTrainer(actor);
  const database = db ?? (await getDb());
  const workspace = await getTrainerWorkspace(actor, database);
  return workspace.assignedMembers.map((member) => ({
    userId: member.userId,
    fullName: member.fullName,
    memberNumber: member.memberNumber,
    assignedAt: member.assignedAt,
  }));
}

export async function listTrainingPlansForTrainer(
  actor: AuthActor,
  memberUserId = "",
  db?: Db,
): Promise<TrainingPlanView[]> {
  requireTrainer(actor);
  const database = await trainingDb(db);
  if (memberUserId) await assertTrainerAssigned(actor.userId, memberUserId, database);

  const match: Document = { gymId: GYM_ID, trainerUserId: actor.userId };
  if (memberUserId) match.memberUserId = memberUserId;
  const rows = await database
    .collection<WorkoutPlanRecord>("workoutPlans")
    .aggregate<PlanAggregateRow>([
      { $match: match },
      ...assignmentStage(actor.userId),
      ...peopleStages(),
      { $sort: { updatedAt: -1, _id: -1 } },
      { $limit: 200 },
      { $project: planProjection() },
    ])
    .toArray();
  return rows.map(toPlanView);
}

export async function listTrainingPlansForMember(
  actor: AuthActor,
  db?: Db,
): Promise<TrainingPlanView[]> {
  requireMember(actor);
  const database = await trainingDb(db);
  const rows = await database
    .collection<WorkoutPlanRecord>("workoutPlans")
    .aggregate<PlanAggregateRow>([
      { $match: { gymId: GYM_ID, memberUserId: actor.userId } },
      ...peopleStages(),
      { $sort: { updatedAt: -1, _id: -1 } },
      { $limit: 100 },
      { $project: planProjection() },
    ])
    .toArray();
  return rows.map(toPlanView);
}

export async function createWorkoutPlanForTrainer(
  actor: AuthActor,
  input: TrainingPlanInput,
  db?: Db,
): Promise<string> {
  requireTrainer(actor);
  const database = await trainingDb(db);
  await assertTrainerAssigned(actor.userId, input.memberUserId, database);
  const now = new Date();
  const result = await database.collection<WorkoutPlanRecord>("workoutPlans").insertOne({
    gymId: GYM_ID,
    trainerUserId: actor.userId,
    memberUserId: input.memberUserId,
    title: input.title,
    goal: input.goal,
    status: "active",
    daysPerWeek: input.daysPerWeek,
    startDate: input.startDate,
    endDate: input.endDate,
    notes: input.notes,
    exercises: input.exercises,
    createdAt: now,
    updatedAt: now,
  });
  return result.insertedId.toString();
}

export async function setWorkoutPlanStatusForTrainer(
  actor: AuthActor,
  planId: string,
  status: TrainingPlanStatus,
  db?: Db,
): Promise<void> {
  requireTrainer(actor);
  if (!ObjectId.isValid(planId)) throw new TrainingNotFoundError();
  const database = await trainingDb(db);
  const updated = await database.collection<WorkoutPlanRecord>("workoutPlans").findOneAndUpdate(
    {
      _id: new ObjectId(planId),
      gymId: GYM_ID,
      trainerUserId: actor.userId,
    },
    { $set: { status, updatedAt: new Date() } },
  );
  if (!updated) throw new TrainingNotFoundError("This workout plan could not be found.");
}

export async function listTrainingAppointmentsForTrainer(
  actor: AuthActor,
  memberUserId = "",
  db?: Db,
): Promise<TrainingAppointmentView[]> {
  requireTrainer(actor);
  const database = await trainingDb(db);
  if (memberUserId) await assertTrainerAssigned(actor.userId, memberUserId, database);

  const match: Document = { gymId: GYM_ID, trainerUserId: actor.userId };
  if (memberUserId) match.memberUserId = memberUserId;
  const rows = await database
    .collection<TrainingAppointmentRecord>("trainingAppointments")
    .aggregate<AppointmentAggregateRow>([
      { $match: match },
      ...assignmentStage(actor.userId),
      ...peopleStages(),
      { $sort: { startsAt: -1, _id: -1 } },
      { $limit: 200 },
      { $project: appointmentProjection() },
    ])
    .toArray();
  return rows.map(toAppointmentView);
}

export async function listTrainingAppointmentsForMember(
  actor: AuthActor,
  db?: Db,
): Promise<TrainingAppointmentView[]> {
  requireMember(actor);
  const database = await trainingDb(db);
  const rows = await database
    .collection<TrainingAppointmentRecord>("trainingAppointments")
    .aggregate<AppointmentAggregateRow>([
      { $match: { gymId: GYM_ID, memberUserId: actor.userId } },
      ...peopleStages(),
      { $sort: { startsAt: -1, _id: -1 } },
      { $limit: 100 },
      { $project: appointmentProjection() },
    ])
    .toArray();
  return rows.map(toAppointmentView);
}

export async function createTrainingAppointmentForTrainer(
  actor: AuthActor,
  input: TrainingAppointmentInput,
  db?: Db,
): Promise<string> {
  requireTrainer(actor);
  const database = await trainingDb(db);
  await assertTrainerAssigned(actor.userId, input.memberUserId, database);
  const now = new Date();
  const result = await database.collection<TrainingAppointmentRecord>("trainingAppointments").insertOne({
    gymId: GYM_ID,
    trainerUserId: actor.userId,
    memberUserId: input.memberUserId,
    title: input.title,
    startsAt: new Date(input.startsAt),
    durationMinutes: input.durationMinutes,
    location: input.location,
    notes: input.notes,
    status: "scheduled",
    createdAt: now,
    updatedAt: now,
  });
  return result.insertedId.toString();
}

export async function setTrainingAppointmentStatusForTrainer(
  actor: AuthActor,
  appointmentId: string,
  status: TrainingAppointmentStatus,
  db?: Db,
): Promise<void> {
  requireTrainer(actor);
  if (!ObjectId.isValid(appointmentId)) throw new TrainingNotFoundError();
  const database = await trainingDb(db);
  const collection = database.collection<TrainingAppointmentRecord>("trainingAppointments");
  const appointment = await collection.findOne({
    _id: new ObjectId(appointmentId),
    gymId: GYM_ID,
    trainerUserId: actor.userId,
  });
  if (!appointment) throw new TrainingNotFoundError("This session could not be found.");
  if (appointment.status === status) return;
  if (appointment.status !== "scheduled") {
    throw new TrainingStateError(
      appointment.status === "completed"
        ? "Completed sessions cannot be changed."
        : "Cancelled sessions cannot be changed.",
    );
  }
  const result = await collection.updateOne(
    {
      _id: appointment._id,
      gymId: GYM_ID,
      trainerUserId: actor.userId,
      status: "scheduled",
    },
    { $set: { status, updatedAt: new Date() } },
  );
  if (!result.modifiedCount) {
    throw new TrainingStateError("This session changed while you were updating it. Refresh and try again.");
  }
}

export async function listTrainingProgressForTrainer(
  actor: AuthActor,
  memberUserId = "",
  db?: Db,
): Promise<TrainingProgressView[]> {
  requireTrainer(actor);
  const database = await trainingDb(db);
  if (memberUserId) await assertTrainerAssigned(actor.userId, memberUserId, database);

  const match: Document = { gymId: GYM_ID, trainerUserId: actor.userId };
  if (memberUserId) match.memberUserId = memberUserId;
  const rows = await database
    .collection<ProgressRecord>("progressRecords")
    .aggregate<ProgressAggregateRow>([
      { $match: match },
      ...assignmentStage(actor.userId),
      ...peopleStages(),
      { $sort: { recordedAt: -1, _id: -1 } },
      { $limit: 200 },
      { $project: progressProjection() },
    ])
    .toArray();
  return rows.map(toProgressView);
}

export async function listTrainingProgressForMember(
  actor: AuthActor,
  db?: Db,
): Promise<TrainingProgressView[]> {
  requireMember(actor);
  const database = await trainingDb(db);
  const rows = await database
    .collection<ProgressRecord>("progressRecords")
    .aggregate<ProgressAggregateRow>([
      { $match: { gymId: GYM_ID, memberUserId: actor.userId } },
      ...peopleStages(),
      { $sort: { recordedAt: -1, _id: -1 } },
      { $limit: 100 },
      { $project: progressProjection() },
    ])
    .toArray();
  return rows.map(toProgressView);
}

export async function createTrainingProgressForTrainer(
  actor: AuthActor,
  input: TrainingProgressInput,
  db?: Db,
): Promise<string> {
  requireTrainer(actor);
  const database = await trainingDb(db);
  await assertTrainerAssigned(actor.userId, input.memberUserId, database);
  const result = await database.collection<ProgressRecord>("progressRecords").insertOne({
    gymId: GYM_ID,
    trainerUserId: actor.userId,
    memberUserId: input.memberUserId,
    recordedAt: input.recordedAt,
    weightKg: input.weightKg ?? null,
    bodyFatPercent: input.bodyFatPercent ?? null,
    chestCm: input.chestCm ?? null,
    waistCm: input.waistCm ?? null,
    hipsCm: input.hipsCm ?? null,
    notes: input.notes,
    createdAt: new Date(),
  });
  return result.insertedId.toString();
}
