import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import sharp from "sharp";
import type { AuthActor } from "@/lib/authorization";
import { GYM_ID } from "@/server/identity";
import {
  clearAccountAvatar,
  resolveAccountImage,
  setAccountAvatar,
} from "@/server/profile-picture";
import { storageAssets } from "@/server/storage/repository";

const { uploadMock, deleteMock } = vi.hoisted(() => ({
  uploadMock: vi.fn(),
  deleteMock: vi.fn(),
}));

vi.mock("@/server/storage/cloudinary", () => ({
  uploadCloudinaryBuffer: uploadMock,
  deleteCloudinaryAsset: deleteMock,
  generatePrivateDownloadUrl: vi.fn(() => ({ url: "https://api.cloudinary.test/download", expiresAt: 1 })),
  generateSignedUpload: vi.fn(() => ({ cloudName: "test" })),
}));

let server: MongoMemoryServer;
let client: MongoClient;
let db: Db;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  client = await MongoClient.connect(server.getUri());
}, 180_000);

afterAll(async () => {
  await client?.close();
  await server?.stop();
});

beforeEach(() => {
  db = client.db(`profile_picture_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  uploadMock.mockReset();
  deleteMock.mockReset();
  deleteMock.mockResolvedValue(undefined);
  uploadMock.mockImplementation(async (input: {
    publicId: string;
    resourceType: "image" | "raw";
    deliveryType: "upload" | "authenticated";
    buffer: Buffer;
  }) => ({
    assetId: "provider-asset",
    publicId: input.publicId,
    version: 1,
    secureUrl:
      input.deliveryType === "upload"
        ? `https://res.cloudinary.com/test-cloud/image/upload/${input.publicId}.png`
        : "",
    format: "png",
    bytes: input.buffer.length,
    width: 4,
    height: 4,
    resourceType: "image",
    deliveryType: input.deliveryType,
  }));
});

async function png(): Promise<Buffer> {
  return sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 5, g: 6, b: 7 } },
  })
    .png()
    .toBuffer();
}

function actor(role: AuthActor["role"], userId: string): AuthActor {
  return {
    userId,
    name: `${role} User`,
    email: `${role.toLowerCase()}@example.test`,
    role,
    permissions: [],
    twoFactorEnabled: true,
  };
}

async function seedStaff(): Promise<{ userId: string; objectId: ObjectId }> {
  const objectId = new ObjectId();
  await db.collection("user").insertOne({
    _id: objectId,
    name: "Staff User",
    email: "staff@example.test",
    image: null,
  });
  return { userId: objectId.toHexString(), objectId };
}

async function seedMember(): Promise<string> {
  const objectId = new ObjectId();
  await db.collection("user").insertOne({
    _id: objectId,
    name: "Member User",
    email: "member@example.test",
    image: null,
  });
  await db.collection("memberProfiles").insertOne({
    gymId: GYM_ID,
    userId: objectId.toHexString(),
    profilePhotoPath: "",
  });
  return objectId.toHexString();
}

async function seedTrainer(withProfile: boolean): Promise<string> {
  const objectId = new ObjectId();
  await db.collection("user").insertOne({
    _id: objectId,
    name: "Trainer User",
    email: "trainer@example.test",
    image: null,
  });
  if (withProfile) {
    await db.collection("trainerProfiles").insertOne({
      gymId: GYM_ID,
      userId: objectId.toHexString(),
      profilePhotoPath: "",
    });
  }
  return objectId.toHexString();
}

async function readReference(role: AuthActor["role"], userId: string): Promise<unknown> {
  if (role === "Member") {
    const profile = await db.collection("memberProfiles").findOne({ gymId: GYM_ID, userId });
    return profile?.profilePhotoPath;
  }
  if (role === "Trainer") {
    const profile = await db.collection("trainerProfiles").findOne({ gymId: GYM_ID, userId });
    if (profile) return profile.profilePhotoPath;
  }
  const user = await db.collection("user").findOne({ _id: new ObjectId(userId) });
  return user?.image;
}

describe("account profile picture lifecycle", { timeout: 20_000 }, () => {
  it.each([
    ["Member", "private"],
    ["Trainer", "public"],
    ["Owner", "private"],
    ["Administrator", "private"],
    ["Reception", "private"],
  ] as const)("uploads, replaces and removes an avatar for %s accounts", async (role, visibility) => {
    const userId =
      role === "Member"
        ? await seedMember()
        : role === "Trainer"
          ? await seedTrainer(true)
          : (await seedStaff()).userId;
    const current = actor(role, userId);

    expect(await resolveAccountImage({ role, userId, db })).toBeNull();

    const first = await setAccountAvatar({
      actor: current,
      buffer: await png(),
      originalFilename: "avatar.png",
      db,
    });
    expect(first.src).toBeTruthy();
    expect(await readReference(role, userId)).toBe(first.src);
    expect(await resolveAccountImage({ role, userId, db })).toBe(first.src);

    const record = await storageAssets(db).findOne({ assetId: first.assetId });
    expect(record).toMatchObject({
      visibility,
      entityType: role === "Member" ? "member" : role === "Trainer" ? "trainer" : "user",
      purpose:
        role === "Member"
          ? "member-profile"
          : role === "Trainer"
            ? "trainer-profile"
            : "staff-profile",
      status: "active",
    });

    const second = await setAccountAvatar({
      actor: current,
      buffer: await png(),
      originalFilename: "avatar-2.png",
      db,
    });
    expect(await readReference(role, userId)).toBe(second.src);
    expect((await storageAssets(db).findOne({ assetId: first.assetId }))?.status).toBe(
      "superseded",
    );

    await clearAccountAvatar({ actor: current, db });
    const cleared = await readReference(role, userId);
    expect(cleared === "" || cleared === null).toBe(true);
    expect(await resolveAccountImage({ role, userId, db })).toBeNull();
    expect((await storageAssets(db).findOne({ assetId: second.assetId }))?.status).toBe(
      "deleted",
    );
    expect(deleteMock).toHaveBeenCalled();
  });

  it("keeps a removed avatar active while another record still references it", async () => {
    const userId = await seedMember();
    const member = actor("Member", userId);
    const uploaded = await setAccountAvatar({
      actor: member,
      buffer: await png(),
      originalFilename: "avatar.png",
      db,
    });

    await db.collection("trainerProfiles").insertOne({
      gymId: GYM_ID,
      userId: "trainer-other",
      profilePhotoPath: uploaded.src,
    });

    await clearAccountAvatar({ actor: member, db });

    expect((await storageAssets(db).findOne({ assetId: uploaded.assetId }))?.status).toBe(
      "active",
    );
    expect(deleteMock).not.toHaveBeenCalled();
    expect(await readReference("Member", userId)).toBe("");
  });

  it("restores the avatar reference when the provider delete fails", async () => {
    const { userId } = await seedStaff();
    const receptionist = actor("Reception", userId);
    const uploaded = await setAccountAvatar({
      actor: receptionist,
      buffer: await png(),
      originalFilename: "avatar.png",
      db,
    });
    deleteMock.mockRejectedValueOnce(new Error("provider down"));

    await expect(clearAccountAvatar({ actor: receptionist, db })).rejects.toThrow(
      "provider down",
    );

    expect(await readReference("Reception", userId)).toBe(uploaded.src);
    expect((await storageAssets(db).findOne({ assetId: uploaded.assetId }))?.status).toBe(
      "active",
    );
  });

  it("never changes another account's picture", async () => {
    const first = await seedStaff();
    const second = await seedStaff();

    const uploaded = await setAccountAvatar({
      actor: actor("Administrator", first.userId),
      buffer: await png(),
      originalFilename: "admin.png",
      db,
    });
    expect(await readReference("Administrator", first.userId)).toBe(uploaded.src);
    expect(await readReference("Administrator", second.userId)).toBeNull();

    await setAccountAvatar({
      actor: actor("Reception", second.userId),
      buffer: await png(),
      originalFilename: "reception.png",
      db,
    });
    expect(await readReference("Administrator", first.userId)).toBe(uploaded.src);
    expect(await readReference("Reception", second.userId)).not.toBeNull();
  });

  it("uses the account image for a trainer without a trainer profile", async () => {
    const userId = await seedTrainer(false);
    const trainer = actor("Trainer", userId);
    const uploaded = await setAccountAvatar({
      actor: trainer,
      buffer: await png(),
      originalFilename: "trainer.png",
      db,
    });

    expect(await readReference("Trainer", userId)).toBe(uploaded.src);
    expect(await resolveAccountImage({ role: "Trainer", userId, db })).toBe(uploaded.src);
  });

  it("rejects invalid formats and oversized images before calling the provider", async () => {
    const userId = await seedMember();
    const member = actor("Member", userId);

    await expect(
      setAccountAvatar({
        actor: member,
        buffer: Buffer.from("this is not an image"),
        originalFilename: "notes.txt",
        db,
      }),
    ).rejects.toThrow(/JPEG, PNG or WebP/i);
    expect(uploadMock).not.toHaveBeenCalled();

    const previous = process.env.STORAGE_MAX_IMAGE_BYTES;
    process.env.STORAGE_MAX_IMAGE_BYTES = "10";
    try {
      await expect(
        setAccountAvatar({
          actor: member,
          buffer: await png(),
          originalFilename: "avatar.png",
          db,
        }),
      ).rejects.toThrow(/size limit/i);
      expect(uploadMock).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.STORAGE_MAX_IMAGE_BYTES;
      else process.env.STORAGE_MAX_IMAGE_BYTES = previous;
    }
  });

  it("ignores unsafe image references when resolving an avatar", async () => {
    const { userId } = await seedStaff();
    await db
      .collection("user")
      .updateOne({ _id: new ObjectId(userId) }, { $set: { image: "javascript:alert(1)" } });
    expect(await resolveAccountImage({ role: "Reception", userId, db })).toBeNull();
  });
});
