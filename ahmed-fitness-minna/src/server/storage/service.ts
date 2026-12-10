import "server-only";
import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import {
  DOCUMENT_CATEGORY_FOLDERS,
  IMAGE_PURPOSE_FOLDERS,
  isPrivateImagePurpose,
  privateStorageImagePath,
  type DocumentCategory,
  type ImagePurpose,
} from "@/config/storage";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";
import {
  deleteCloudinaryAsset,
  generatePrivateDownloadUrl,
  generateSignedUpload,
  uploadCloudinaryBuffer,
} from "@/server/storage/cloudinary";
import { getCloudinaryConfig, getStorageLimits } from "@/server/storage/config";
import {
  createAssetId,
  ensureStorageIndexes,
  findAsset,
  findAssetReferences,
  insertAsset,
  setAssetStatus,
} from "@/server/storage/repository";
import {
  StorageValidationError,
  validateDocumentBuffer,
  validateImageBuffer,
} from "@/server/storage/validation";
import type {
  StorageAssetRecord,
  StorageAssetSummary,
  StorageEntityType,
} from "@/server/storage/types";

export class StorageInUseError extends Error {
  readonly references: string[];

  constructor(references: string[]) {
    super("The asset is still referenced by another record.");
    this.name = "StorageInUseError";
    this.references = references;
  }
}

type BaseUploadInput = {
  actorUserId: string;
  entityType: StorageEntityType;
  entityId: string | null;
  field: string | null;
  ownerUserId: string | null;
  buffer: Buffer;
  originalFilename: string;
  db?: Db;
};

export type UploadImageInput = BaseUploadInput & {
  purpose: ImagePurpose;
};

export type UploadDocumentInput = BaseUploadInput & {
  category: DocumentCategory;
};

function checksumOf(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function toSummary(record: StorageAssetRecord): StorageAssetSummary {
  const src =
    record.visibility === "public"
      ? record.secureUrl || null
      : record.resourceType === "image"
        ? privateStorageImagePath(record.assetId)
        : null;
  return {
    assetId: record.assetId,
    purpose: record.purpose,
    resourceType: record.resourceType,
    visibility: record.visibility,
    src,
    width: record.width,
    height: record.height,
    originalFilename: record.originalFilename,
    bytes: record.bytes,
    mimeType: record.mimeType,
  };
}

/**
 * Uploads a public or private image. Member and staff profile photos use
 * authenticated delivery and are only ever served through the internal view
 * route; every other image purpose is public.
 */
export async function uploadImage(input: UploadImageInput): Promise<StorageAssetSummary> {
  const database = input.db ?? (await getDb());
  await ensureStorageIndexes(database);
  const limits = getStorageLimits();
  const validated = await validateImageBuffer(input.buffer, limits.maxImageBytes);

  const assetId = createAssetId();
  const folder = IMAGE_PURPOSE_FOLDERS[input.purpose];
  const visibility = isPrivateImagePurpose(input.purpose) ? "private" : "public";
  const deliveryType = visibility === "private" ? "authenticated" : "upload";
  const publicId = `${folder}/${assetId}`;

  const result = await uploadCloudinaryBuffer({
    buffer: validated.buffer,
    mimeType: validated.mimeType,
    publicId,
    resourceType: "image",
    deliveryType,
  });

  const now = new Date();
  const record: StorageAssetRecord = {
    gymId: GYM_ID,
    assetId,
    provider: "cloudinary",
    publicId: result.publicId,
    version: result.version,
    resourceType: "image",
    deliveryType,
    visibility,
    purpose: input.purpose,
    folder,
    secureUrl: result.secureUrl,
    format: result.format || validated.format,
    mimeType: validated.mimeType,
    bytes: result.bytes,
    width: result.width ?? validated.width,
    height: result.height ?? validated.height,
    originalFilename: input.originalFilename,
    checksum: checksumOf(validated.buffer),
    ownerUserId: input.ownerUserId,
    entityType: input.entityType,
    entityId: input.entityId,
    field: input.field,
    status: "active",
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
  };

  try {
    await insertAsset(record, database);
  } catch (error) {
    await deleteCloudinaryAsset({
      publicId: result.publicId,
      resourceType: "image",
      deliveryType,
    }).catch(() => undefined);
    throw error;
  }

  return toSummary(record);
}

/** Uploads a private document using Cloudinary raw, authenticated delivery. */
export async function uploadDocument(
  input: UploadDocumentInput,
): Promise<StorageAssetSummary> {
  const database = input.db ?? (await getDb());
  await ensureStorageIndexes(database);
  const limits = getStorageLimits();
  const validated = validateDocumentBuffer(
    input.buffer,
    input.originalFilename,
    limits.maxDocumentBytes,
  );

  const assetId = createAssetId();
  const folder = DOCUMENT_CATEGORY_FOLDERS[input.category];
  const publicId = `${folder}/${assetId}.${validated.extension}`;

  const result = await uploadCloudinaryBuffer({
    buffer: validated.buffer,
    mimeType: validated.mimeType,
    publicId,
    resourceType: "raw",
    deliveryType: "authenticated",
  });

  const now = new Date();
  const record: StorageAssetRecord = {
    gymId: GYM_ID,
    assetId,
    provider: "cloudinary",
    publicId: result.publicId,
    version: result.version,
    resourceType: "raw",
    deliveryType: "authenticated",
    visibility: "private",
    purpose: "document",
    folder,
    secureUrl: result.secureUrl,
    format: validated.format,
    mimeType: validated.mimeType,
    bytes: result.bytes,
    originalFilename: input.originalFilename,
    checksum: checksumOf(validated.buffer),
    ownerUserId: input.ownerUserId,
    entityType: input.entityType,
    entityId: input.entityId,
    field: input.field,
    documentCategory: input.category,
    status: "active",
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
  };

  try {
    await insertAsset(record, database);
  } catch (error) {
    await deleteCloudinaryAsset({
      publicId: result.publicId,
      resourceType: "raw",
      deliveryType: "authenticated",
    }).catch(() => undefined);
    throw error;
  }

  return toSummary(record);
}

/**
 * Uploads a replacement image. The previous asset is preserved (never deleted
 * here). It is only marked superseded when nothing else references it.
 */
export async function replaceFile(
  previousAssetId: string | null,
  input: UploadImageInput,
): Promise<StorageAssetSummary> {
  const database = input.db ?? (await getDb());
  const previous = previousAssetId ? await findAsset(previousAssetId, database) : null;
  const summary = await uploadImage(input);
  if (previous) {
    const references = await findAssetReferences(previous, database);
    if (references.length === 0) {
      await setAssetStatus(previous.assetId, "superseded", database);
      await database.collection<StorageAssetRecord>("storageAssets").updateOne(
        { gymId: GYM_ID, assetId: previous.assetId },
        { $set: { supersededByAssetId: summary.assetId } },
      );
    }
  }
  return summary;
}

export async function getFileMetadata(
  assetId: string,
  db?: Db,
): Promise<StorageAssetRecord | null> {
  return findAsset(assetId, db);
}

/**
 * Deletes an asset only after confirming no active record still references it.
 * The provider call is bracketed by deleting/active status transitions so a
 * failed cloud delete cannot leave a silently orphaned metadata row.
 */
export async function deleteFile(asset: StorageAssetRecord, db?: Db): Promise<void> {
  const database = db ?? (await getDb());
  const references = await findAssetReferences(asset, database);
  if (references.length > 0) {
    throw new StorageInUseError(
      references.map((reference) => `${reference.collection}:${reference.id}`),
    );
  }

  await setAssetStatus(asset.assetId, "deleting", database);
  try {
    await deleteCloudinaryAsset({
      publicId: asset.publicId,
      resourceType: asset.resourceType,
      deliveryType: asset.deliveryType,
    });
    await setAssetStatus(asset.assetId, "deleted", database);
  } catch (error) {
    await setAssetStatus(asset.assetId, "active", database);
    throw error;
  }
}

/** Internal capability; intentionally never exposed through a route. */
export function createSignedUpload(input: {
  publicId: string;
  resourceType: StorageAssetRecord["resourceType"];
  deliveryType: StorageAssetRecord["deliveryType"];
}) {
  return generateSignedUpload(input);
}

export function createPrivateDownloadUrl(
  asset: StorageAssetRecord,
  options?: { attachment?: string; ttlSeconds?: number },
): { url: string; expiresAt: number } {
  if (!getCloudinaryConfig()) {
    throw new StorageValidationError("Cloud storage is not configured.");
  }
  const ttlSeconds = options?.ttlSeconds ?? getStorageLimits().privateUrlTtlSeconds;
  return generatePrivateDownloadUrl({
    publicId: asset.publicId,
    format: asset.format,
    resourceType: asset.resourceType,
    deliveryType: asset.deliveryType,
    ttlSeconds,
    attachment: options?.attachment,
  });
}
