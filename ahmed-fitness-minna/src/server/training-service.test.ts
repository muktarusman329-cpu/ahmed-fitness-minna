import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { AuthActor } from "@/lib/authorization";
import { GYM_ID } from "@/server/identity";
import {
  createTrainingAppointmentForTrainer,
  createTrainingProgressForTrainer,
  createWorkoutPlanForTrainer,
  listTrainingAppointmentsForMember,
  listTrainingAppointmentsForTrainer,
  listTrainingMembersForTrainer,
  listTrainingPlansForMember,
  listTrainingPlansForTrainer,
  listTrainingProgressForMember,
  listTrainingProgressForTrainer,
  setTrainingAppointmentStatusForTrainer,
  setWorkoutPlanStatusForTrainer,
  TrainingAccessError,
  TrainingNotFoundError,
  TrainingStateError,
} from "@/server/training-service";

let server: MongoMemoryServer;
let client: MongoClient;
let dbSeq = 0;

const trainerId = new ObjectId().toHexString();
const otherTrainerId = new ObjectId().toHexString();
const memberId = new ObjectId().toHexString();
const otherMemberId = new ObjectId().toHexString();

const trainer = makeActor(trainerId, "Trainer", "Coach Ada");
const otherTrainer = makeActor(otherTrainerId, "Trainer", "Coach Bala");
const member = makeActor(memberId, "Member", "Ifeoma Okafor");
const otherMember = makeActor(otherMemberId, "Member", "Samuel Eze");

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  client = await MongoClient.connect(server.getUri());
}, 180_000);

afterAll(async () => {
  await client?.close();
  await server?.stop();
});

function makeActor(
  userId: string,
  role: AuthActor["role"],
  name: string,
): AuthActor {
  return {
    userId,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.test`,
    role,
    permissions: [],
    twoFactorEnabled: false,
  };
}

async function freshDb(): Promise<Db> {
  dbSeq += 1;
  const db = client.db(`training_${Date.now()}_${dbSeq}`);
  const now = new Date();
  await db.collection("user").insertMany([
    { _id: new ObjectId(trainerId), name: "Coach Ada", email: "ada@example.test", emailVerified: true, createdAt: now },
    { _id: new ObjectId(otherTrainerId), name: "Coach Bala", email: "bala@example.test", emailVerified: true, createdAt: now },
    { _id: new ObjectId(memberId), name: "Ifeoma Okafor", email: "ifeoma@example.test", emailVerified: true, createdAt: now },
    { _id: new ObjectId(otherMemberId), name: "Samuel Eze", email: "samuel@example.test", emailVerified: true, createdAt: now },
  ]);
  await db.collection("roleAssignments").insertMany([
    { gymId: GYM_ID, userId: trainerId, role: "Trainer", permissions: [], assignedBy: null, assignedAt: now, updatedAt: now },
    { gymId: GYM_ID, userId: otherTrainerId, role: "Trainer", permissions: [], assignedBy: null, assignedAt: now, updatedAt: now },
    { gymId: GYM_ID, userId: memberId, role: "Member", permissions: [], assignedBy: null, assignedAt: now, updatedAt: now },
    { gymId: GYM_ID, userId: otherMemberId, role: "Member", permissions: [], assignedBy: null, assignedAt: now, updatedAt: now },
  ]);
  await db.collection("trainerProfiles").insertMany([
    {
      gymId: GYM_ID,
      userId: trainerId,
      title: "Strength Coach",
      bio: "",
      phone: "",
      qualifications: [],
      specialties: ["Strength"],
      availability: [],
      profilePhotoPath: "",
      active: true,
      createdAt: now,
      updatedAt: now,
      createdBy: "owner",
    },
    {
      gymId: GYM_ID,
      userId: otherTrainerId,
      title: "Conditioning Coach",
      bio: "",
      phone: "",
      qualifications: [],
      specialties: ["Conditioning"],
      availability: [],
      profilePhotoPath: "",
      active: true,
      createdAt: now,
      updatedAt: now,
      createdBy: "owner",
    },
  ]);
  await db.collection("memberProfiles").insertMany([
    {
      gymId: GYM_ID,
      userId: memberId,
      memberNumber: "AF-000001",
      fullName: "Ifeoma Okafor",
      phone: "",
      dateOfBirth: "",
      address: "",
      emergencyContact: { name: "", relationship: "", phone: "" },
      profilePhotoPath: "",
      createdAt: now,
      updatedAt: now,
      createdBy: "owner",
    },
    {
      gymId: GYM_ID,
      userId: otherMemberId,
      memberNumber: "AF-000002",
      fullName: "Samuel Eze",
      phone: "",
      dateOfBirth: "",
      address: "",
      emergencyContact: { name: "", relationship: "", phone: "" },
      profilePhotoPath: "",
      createdAt: now,
      updatedAt: now,
      createdBy: "owner",
    },
  ]);
  await db.collection("trainerAssignments").insertOne({
    gymId: GYM_ID,
    trainerUserId: trainerId,
    memberUserId: memberId,
    active: true,
    assignedAt: now,
    assignedBy: "owner",
  });
  return db;
}

const planInput = {
  memberUserId: memberId,
  title: "Strength foundation",
  goal: "Build consistent full-body strength.",
  daysPerWeek: 3,
  startDate: "2026-12-05",
  endDate: "",
  notes: "Keep the first two weeks conservative.",
  exercises: [
    { name: "Goblet squat", sets: 3, reps: "8-10", restSeconds: 90, notes: "" },
    { name: "Push-up", sets: 3, reps: "10", restSeconds: 60, notes: "Incline if needed." },
  ],
};

describe("training service", { timeout: 20_000 }, () => {
  it("lists only members actively assigned to the trainer", async () => {
    const db = await freshDb();
    const members = await listTrainingMembersForTrainer(trainer, db);
    expect(members).toEqual([
      expect.objectContaining({
        userId: memberId,
        fullName: "Ifeoma Okafor",
        memberNumber: "AF-000001",
      }),
    ]);

    const otherMembers = await listTrainingMembersForTrainer(otherTrainer, db);
    expect(otherMembers).toEqual([]);
  });

  it("creates plans for assigned members and exposes them to the member", async () => {
    const db = await freshDb();
    const planId = await createWorkoutPlanForTrainer(trainer, planInput, db);
    expect(ObjectId.isValid(planId)).toBe(true);

    const trainerPlans = await listTrainingPlansForTrainer(trainer, "", db);
    expect(trainerPlans).toHaveLength(1);
    expect(trainerPlans[0]).toMatchObject({
      id: planId,
      memberName: "Ifeoma Okafor",
      memberNumber: "AF-000001",
      trainerName: "Coach Ada",
      title: "Strength foundation",
      status: "active",
      daysPerWeek: 3,
    });
    expect(trainerPlans[0].exercises).toHaveLength(2);

    const memberPlans = await listTrainingPlansForMember(member, db);
    expect(memberPlans.map((plan) => plan.id)).toEqual([planId]);

    const otherMemberPlans = await listTrainingPlansForMember(otherMember, db);
    expect(otherMemberPlans).toEqual([]);
  });

  it("rejects plans for members outside the trainer's assignment", async () => {
    const db = await freshDb();
    await expect(
      createWorkoutPlanForTrainer(
        trainer,
        { ...planInput, memberUserId: otherMemberId },
        db,
      ),
    ).rejects.toBeInstanceOf(TrainingAccessError);

    await expect(
      listTrainingPlansForTrainer(trainer, otherMemberId, db),
    ).rejects.toBeInstanceOf(TrainingAccessError);
  });

  it("hides plans from other trainers and non-member actors", async () => {
    const db = await freshDb();
    const planId = await createWorkoutPlanForTrainer(trainer, planInput, db);

    expect(await listTrainingPlansForTrainer(otherTrainer, "", db)).toEqual([]);
    await expect(
      setWorkoutPlanStatusForTrainer(otherTrainer, planId, "archived", db),
    ).rejects.toBeInstanceOf(TrainingNotFoundError);
    await expect(
      createWorkoutPlanForTrainer(member, planInput, db),
    ).rejects.toBeInstanceOf(TrainingAccessError);

    await setWorkoutPlanStatusForTrainer(trainer, planId, "archived", db);
    const archived = await listTrainingPlansForMember(member, db);
    expect(archived[0].status).toBe("archived");
  });

  it("schedules sessions and enforces terminal statuses", async () => {
    const db = await freshDb();
    const appointmentId = await createTrainingAppointmentForTrainer(
      trainer,
      {
        memberUserId: memberId,
        title: "Upper body session",
        startsAt: "2026-12-08T09:00:00.000Z",
        durationMinutes: 60,
        location: "Main floor",
        notes: "Bring a towel.",
      },
      db,
    );

    const trainerSessions = await listTrainingAppointmentsForTrainer(trainer, "", db);
    expect(trainerSessions[0]).toMatchObject({
      id: appointmentId,
      memberName: "Ifeoma Okafor",
      title: "Upper body session",
      status: "scheduled",
      durationMinutes: 60,
    });

    await setTrainingAppointmentStatusForTrainer(trainer, appointmentId, "completed", db);
    await expect(
      setTrainingAppointmentStatusForTrainer(trainer, appointmentId, "cancelled", db),
    ).rejects.toBeInstanceOf(TrainingStateError);

    const memberSessions = await listTrainingAppointmentsForMember(member, db);
    expect(memberSessions[0].status).toBe("completed");
    const otherSessions = await listTrainingAppointmentsForMember(otherMember, db);
    expect(otherSessions).toEqual([]);
  });

  it("records progress for assigned members and keeps it member-scoped", async () => {
    const db = await freshDb();
    await createTrainingProgressForTrainer(
      trainer,
      {
        memberUserId: memberId,
        recordedAt: "2026-12-01",
        weightKg: 72.5,
        waistCm: 81,
        notes: "Baseline check-in.",
      },
      db,
    );

    const trainerRecords = await listTrainingProgressForTrainer(trainer, memberId, db);
    expect(trainerRecords[0]).toMatchObject({
      memberName: "Ifeoma Okafor",
      recordedAt: "2026-12-01",
      weightKg: 72.5,
      waistCm: 81,
      bodyFatPercent: null,
      chestCm: null,
    });

    const memberRecords = await listTrainingProgressForMember(member, db);
    expect(memberRecords[0].notes).toBe("Baseline check-in.");
    expect(await listTrainingProgressForMember(otherMember, db)).toEqual([]);
    await expect(
      createTrainingProgressForTrainer(
        trainer,
        {
          memberUserId: otherMemberId,
          recordedAt: "2026-12-01",
          weightKg: 80,
          notes: "",
        },
        db,
      ),
    ).rejects.toBeInstanceOf(TrainingAccessError);
  });
});
