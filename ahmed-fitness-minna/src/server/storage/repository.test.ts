import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { GYM_ID } from "@/server/identity";
import {
  ensureStorageIndexes,
  findAssetReferences,
  insertAsset,
  storageAssets,
} from "@/server/storage/repository";
import { deleteFile, StorageInUseError } from "@/server/storage/service";
import type { StorageAssetRecord } from "@/server/storage/types";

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

beforeEach(async () => {
  db = client.db(`storage_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  await ensureStorageIndexes(db);
});

function asset(overrides: Partial<StorageAssetRecord>): StorageAssetRecord {
  const now = new Date();
  return {
    gymId: GYM_ID,
    assetId: "asset-0000000001",
    provider: "cloudinary",
    publicId: "ahmed-fitness/website/hero/one",
    version: 1,
    resourceType: "image",
    deliveryType: "upload",
    visibility: "public",
    purpose: "website-hero",
    folder: "ahmed-fitness/website/hero",
    secureUrl: "https://res.cloudinary.com/test/image/upload/ahmed-fitness/website/hero/one.webp",
    format: "webp",
    mimeType: "image/webp",
    bytes: 100,
    originalFilename: "hero.jpg",
    checksum: "checksum-1",
    ownerUserId: null,
    entityType: "gymSettings",
    entityId: null,
    field: "hero.poster.src",
    status: "active",
    createdAt: now,
    updatedAt: now,
    createdBy: "test",
    ...overrides,
  };
}

describe("storage asset references", { timeout: 20_000 }, () => {
  it("blocks deletion while settings or profiles still point at an asset", async () => {
    const publicAsset = asset({});
    const privateAsset = asset({
      assetId: "asset-0000000002",
      publicId: "ahmed-fitness/members/two",
      deliveryType: "authenticated",
      visibility: "private",
      purpose: "member-profile",
      secureUrl: "",
    });
    await insertAsset(publicAsset, db);
    await insertAsset(privateAsset, db);

    await db.collection<{ _id: string; settings: unknown }>("gymSettings").insertOne({
      _id: GYM_ID,
      settings: { hero: { poster: { src: publicAsset.secureUrl } } },
    });
    await db.collection("memberProfiles").insertOne({
      gymId: GYM_ID,
      userId: "member-1",
      profilePhotoPath: `/api/storage/assets/${privateAsset.assetId}/view`,
    });
    await db.collection("trainerProfiles").insertOne({
      gymId: GYM_ID,
      userId: "trainer-1",
      profilePhotoPath: publicAsset.secureUrl,
    });

    const publicReferences = await findAssetReferences(publicAsset, db);
    expect(publicReferences).toEqual(
      expect.arrayContaining([
        { collection: "gymSettings", id: GYM_ID },
        { collection: "trainerProfiles", id: "trainer-1" },
      ]),
    );
    expect(publicReferences).not.toEqual(
      expect.arrayContaining([{ collection: "memberProfiles", id: "member-1" }]),
    );

    const privateReferences = await findAssetReferences(privateAsset, db);
    expect(privateReferences).toEqual([{ collection: "memberProfiles", id: "member-1" }]);

    await expect(deleteFile(publicAsset, db)).rejects.toBeInstanceOf(StorageInUseError);
    await expect(deleteFile(privateAsset, db)).rejects.toBeInstanceOf(StorageInUseError);
  });

  it("blocks deletion while a user avatar field references the asset", async () => {
    const staffAsset = asset({
      assetId: "asset-0000000004",
      publicId: "ahmed-fitness/staff/four",
      deliveryType: "authenticated",
      visibility: "private",
      purpose: "staff-profile",
      entityType: "user",
      entityId: "staff-1",
      secureUrl: "",
    });
    await insertAsset(staffAsset, db);
    const userId = new ObjectId();
    await db.collection("user").insertOne({
      _id: userId,
      image: `/api/storage/assets/${staffAsset.assetId}/view`,
    });

    expect(await findAssetReferences(staffAsset, db)).toEqual([
      { collection: "user", id: userId.toString() },
    ]);
    await expect(deleteFile(staffAsset, db)).rejects.toBeInstanceOf(StorageInUseError);
  });

  it("reports no references for an unused asset", async () => {
    const orphan = asset({ assetId: "asset-0000000003", publicId: "ahmed-fitness/website/hero/three" });
    await insertAsset(orphan, db);
    expect(await findAssetReferences(orphan, db)).toEqual([]);
  });
});

describe("storage asset indexes", { timeout: 20_000 }, () => {
  it("rejects duplicate asset identifiers and public IDs", async () => {
    await insertAsset(asset({}), db);

    await expect(
      insertAsset(asset({ publicId: "ahmed-fitness/website/hero/other" }), db),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      insertAsset(
        asset({
          assetId: "asset-0000000099",
          publicId: "ahmed-fitness/website/hero/one",
        }),
        db,
      ),
    ).rejects.toMatchObject({ code: 11000 });

    expect(await storageAssets(db).countDocuments({})).toBe(1);
  });
});
