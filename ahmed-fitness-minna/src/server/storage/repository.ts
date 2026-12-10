import "server-only";
import { randomBytes } from "node:crypto";
import type { Collection, Db } from "mongodb";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { privateStorageImagePath } from "@/config/storage";
import { GYM_ID } from "@/server/identity";
import type { StorageAssetRecord } from "@/server/storage/types";

export function storageAssets(db: Db): Collection<StorageAssetRecord> {
  return db.collection<StorageAssetRecord>("storageAssets");
}

export async function ensureStorageIndexes(db?: Db): Promise<void> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "storage");
}

export function createAssetId(): string {
  return randomBytes(16).toString("hex");
}

export async function findAsset(
  assetId: string,
  db?: Db,
): Promise<StorageAssetRecord | null> {
  const database = db ?? (await getDb());
  return storageAssets(database).findOne({ gymId: GYM_ID, assetId });
}

export async function insertAsset(
  record: StorageAssetRecord,
  db?: Db,
): Promise<void> {
  const database = db ?? (await getDb());
  await storageAssets(database).insertOne(record);
}

export async function setAssetStatus(
  assetId: string,
  status: StorageAssetRecord["status"],
  db?: Db,
): Promise<void> {
  const database = db ?? (await getDb());
  await storageAssets(database).updateOne(
    { gymId: GYM_ID, assetId },
    { $set: { status, updatedAt: new Date() } },
  );
}

export type AssetReference = {
  collection: "gymSettings" | "memberProfiles" | "trainerProfiles" | "user";
  id: string;
};

export async function findActiveAvatarAsset(
  entityType: "member" | "trainer" | "user",
  entityId: string,
  db?: Db,
): Promise<StorageAssetRecord | null> {
  const database = db ?? (await getDb());
  return storageAssets(database).findOne(
    {
      gymId: GYM_ID,
      entityType,
      entityId,
      purpose: { $in: ["member-profile", "trainer-profile", "staff-profile"] },
      status: "active",
    },
    { sort: { createdAt: -1 } },
  );
}

function referenceCandidates(asset: StorageAssetRecord): string[] {
  const values = [asset.secureUrl, privateStorageImagePath(asset.assetId)]
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  return [...new Set(values)];
}

function objectContainsString(value: unknown, candidates: Set<string>): boolean {
  if (typeof value === "string") return candidates.has(value);
  if (Array.isArray(value)) {
    return value.some((item) => objectContainsString(item, candidates));
  }
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((item) =>
      objectContainsString(item, candidates),
    );
  }
  return false;
}

/**
 * Returns every active record that still points at the asset. Deletion is
 * blocked while this list is non-empty so shared branding/site images cannot be
 * orphaned from the settings or profile that reference them.
 */
export async function findAssetReferences(
  asset: StorageAssetRecord,
  db?: Db,
): Promise<AssetReference[]> {
  const candidates = referenceCandidates(asset);
  if (candidates.length === 0) return [];
  const candidateSet = new Set(candidates);
  const database = db ?? (await getDb());
  const references: AssetReference[] = [];

  const settings = await database
    .collection<{ _id: string; settings?: unknown }>("gymSettings")
    .findOne({ _id: GYM_ID });
  if (settings && objectContainsString(settings.settings, candidateSet)) {
    references.push({ collection: "gymSettings", id: GYM_ID });
  }

  const profileFilter = { gymId: GYM_ID, profilePhotoPath: { $in: candidates } };
  const [members, trainers, users] = await Promise.all([
    database
      .collection<{ userId: string }>("memberProfiles")
      .find(profileFilter)
      .project<{ userId: string }>({ userId: 1 })
      .toArray(),
    database
      .collection<{ userId: string }>("trainerProfiles")
      .find(profileFilter)
      .project<{ userId: string }>({ userId: 1 })
      .toArray(),
    database
      .collection<{ _id: unknown }>("user")
      .find({ image: { $in: candidates } })
      .project<{ _id: unknown }>({ _id: 1 })
      .toArray(),
  ]);
  for (const profile of members) {
    references.push({ collection: "memberProfiles", id: profile.userId });
  }
  for (const profile of trainers) {
    references.push({ collection: "trainerProfiles", id: profile.userId });
  }
  for (const user of users) {
    references.push({ collection: "user", id: String(user._id) });
  }

  return references;
}
