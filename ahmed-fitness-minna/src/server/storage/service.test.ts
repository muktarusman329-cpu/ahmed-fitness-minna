import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MongoClient, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import sharp from "sharp";
import { GYM_ID } from "@/server/identity";
import { storageAssets } from "@/server/storage/repository";
import { deleteFile, replaceFile, uploadImage } from "@/server/storage/service";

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
  db = client.db(`storage_service_${Date.now()}_${Math.random().toString(16).slice(2)}`);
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
    format: input.resourceType === "image" ? "png" : "pdf",
    bytes: input.buffer.length,
    width: input.resourceType === "image" ? 4 : undefined,
    height: input.resourceType === "image" ? 4 : undefined,
    resourceType: input.resourceType,
    deliveryType: input.deliveryType,
  }));
});

async function png(): Promise<Buffer> {
  return sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 1, g: 2, b: 3 } },
  })
    .png()
    .toBuffer();
}

describe("uploadImage", { timeout: 20_000 }, () => {
  it("persists public image metadata after a successful provider upload", async () => {
    const buffer = await png();
    const asset = await uploadImage({
      db,
      actorUserId: "admin-1",
      purpose: "website-hero",
      entityType: "gymSettings",
      entityId: null,
      ownerUserId: null,
      field: "hero.poster.src",
      buffer,
      originalFilename: "hero.png",
    });

    expect(asset.src).toMatch(/^https:\/\/res\.cloudinary\.com\//);
    const record = await storageAssets(db).findOne({ assetId: asset.assetId });
    expect(record).toMatchObject({
      provider: "cloudinary",
      visibility: "public",
      deliveryType: "upload",
      mimeType: "image/png",
      bytes: buffer.length,
      checksum: createHash("sha256").update(buffer).digest("hex"),
      entityType: "gymSettings",
      status: "active",
    });
  });

  it("stores member profile photos privately behind the internal view path", async () => {
    const asset = await uploadImage({
      db,
      actorUserId: "member-1",
      purpose: "member-profile",
      entityType: "member",
      entityId: "member-1",
      ownerUserId: "member-1",
      field: "profilePhotoPath",
      buffer: await png(),
      originalFilename: "me.png",
    });

    expect(asset.src).toBe(`/api/storage/assets/${asset.assetId}/view`);
    const record = await storageAssets(db).findOne({ assetId: asset.assetId });
    expect(record).toMatchObject({
      visibility: "private",
      deliveryType: "authenticated",
      ownerUserId: "member-1",
    });
    expect(record?.secureUrl).toBe("");
  });

  it("stores staff avatars privately behind the internal view path", async () => {
    const asset = await uploadImage({
      db,
      actorUserId: "staff-1",
      purpose: "staff-profile",
      entityType: "user",
      entityId: "staff-1",
      ownerUserId: "staff-1",
      field: "image",
      buffer: await png(),
      originalFilename: "staff.png",
    });

    expect(asset.src).toBe(`/api/storage/assets/${asset.assetId}/view`);
    const record = await storageAssets(db).findOne({ assetId: asset.assetId });
    expect(record).toMatchObject({
      provider: "cloudinary",
      visibility: "private",
      deliveryType: "authenticated",
      purpose: "staff-profile",
      entityType: "user",
      ownerUserId: "staff-1",
    });
    expect(record?.secureUrl).toBe("");
  });

  it("rejects oversized files before calling the provider", async () => {
    const previous = process.env.STORAGE_MAX_IMAGE_BYTES;
    process.env.STORAGE_MAX_IMAGE_BYTES = "10";
    try {
      await expect(
        uploadImage({
          db,
          actorUserId: "admin-1",
          purpose: "website-hero",
          entityType: "gymSettings",
          entityId: null,
          ownerUserId: null,
          field: null,
          buffer: await png(),
          originalFilename: "hero.png",
        }),
      ).rejects.toThrow(/size limit/i);
      expect(uploadMock).not.toHaveBeenCalled();
      expect(await storageAssets(db).countDocuments({})).toBe(0);
    } finally {
      if (previous === undefined) delete process.env.STORAGE_MAX_IMAGE_BYTES;
      else process.env.STORAGE_MAX_IMAGE_BYTES = previous;
    }
  });

  it("does not persist metadata when the provider upload fails", async () => {
    uploadMock.mockRejectedValueOnce(new Error("provider down"));
    await expect(
      uploadImage({
        db,
        actorUserId: "admin-1",
        purpose: "website-hero",
        entityType: "gymSettings",
        entityId: null,
        ownerUserId: null,
        field: null,
        buffer: await png(),
        originalFilename: "hero.png",
      }),
    ).rejects.toThrow("provider down");
    expect(await storageAssets(db).countDocuments({})).toBe(0);
  });
});

describe("replaceFile and deleteFile", { timeout: 20_000 }, () => {
  async function seedPublicAsset() {
    return uploadImage({
      db,
      actorUserId: "admin-1",
      purpose: "website-hero",
      entityType: "gymSettings",
      entityId: null,
      ownerUserId: null,
      field: null,
      buffer: await png(),
      originalFilename: "hero.png",
    });
  }

  it("supersedes an unreferenced previous asset during replacement", async () => {
    const first = await seedPublicAsset();
    const second = await replaceFile(first.assetId, {
      db,
      actorUserId: "admin-1",
      purpose: "website-hero",
      entityType: "gymSettings",
      entityId: null,
      ownerUserId: null,
      field: null,
      buffer: await png(),
      originalFilename: "hero-v2.png",
    });

    const previous = await storageAssets(db).findOne({ assetId: first.assetId });
    expect(previous).toMatchObject({
      status: "superseded",
      supersededByAssetId: second.assetId,
    });
  });

  it("keeps a still-referenced previous asset active during replacement", async () => {
    const first = await seedPublicAsset();
    await db.collection<{ _id: string; settings: unknown }>("gymSettings").insertOne({
      _id: GYM_ID,
      settings: { hero: { poster: { src: first.src } } },
    });

    await replaceFile(first.assetId, {
      db,
      actorUserId: "admin-1",
      purpose: "website-hero",
      entityType: "gymSettings",
      entityId: null,
      ownerUserId: null,
      field: null,
      buffer: await png(),
      originalFilename: "hero-v2.png",
    });

    const previous = await storageAssets(db).findOne({ assetId: first.assetId });
    expect(previous?.status).toBe("active");
  });

  it("deletes unreferenced assets through the provider and marks them deleted", async () => {
    const asset = await seedPublicAsset();
    const record = await storageAssets(db).findOne({ assetId: asset.assetId });
    if (!record) throw new Error("missing record");

    await deleteFile(record, db);

    expect(deleteMock).toHaveBeenCalledWith(
      expect.objectContaining({
        publicId: record.publicId,
        resourceType: "image",
        deliveryType: "upload",
      }),
    );
    const updated = await storageAssets(db).findOne({ assetId: asset.assetId });
    expect(updated?.status).toBe("deleted");
  });

  it("restores the active status when the provider delete fails", async () => {
    const asset = await seedPublicAsset();
    const record = await storageAssets(db).findOne({ assetId: asset.assetId });
    if (!record) throw new Error("missing record");
    deleteMock.mockRejectedValueOnce(new Error("provider down"));

    await expect(deleteFile(record, db)).rejects.toThrow("provider down");

    const updated = await storageAssets(db).findOne({ assetId: asset.assetId });
    expect(updated?.status).toBe("active");
  });
});
