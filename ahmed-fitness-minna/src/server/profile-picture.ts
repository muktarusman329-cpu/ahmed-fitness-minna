import "server-only";
import { ObjectId, type Db, type Document } from "mongodb";
import { safeAvatarImage } from "@/lib/avatar";
import { isPrivateStorageImagePath } from "@/config/storage";
import type { AuthActor } from "@/lib/authorization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID, type AuthRole } from "@/server/identity";
import {
  findActiveAvatarAsset,
  findAsset,
  findAssetReferences,
  setAssetStatus,
  storageAssets,
} from "@/server/storage/repository";
import {
  deleteFile,
  StorageInUseError,
  uploadImage,
  type UploadImageInput,
} from "@/server/storage/service";
import type { StorageAssetRecord, StorageAssetSummary } from "@/server/storage/types";

type AvatarPurpose = UploadImageInput["purpose"];
type AvatarEntityType = UploadImageInput["entityType"];
type AvatarField = "profilePhotoPath" | "image";
type ReferenceStore = "memberProfiles" | "trainerProfiles" | "user";

export type AvatarTarget = {
  entityType: AvatarEntityType;
  purpose: AvatarPurpose;
  field: AvatarField;
};

export function avatarTargetForRole(role: AuthRole): AvatarTarget {
  if (role === "Member") {
    return { entityType: "member", purpose: "member-profile", field: "profilePhotoPath" };
  }
  if (role === "Trainer") {
    return { entityType: "trainer", purpose: "trainer-profile", field: "profilePhotoPath" };
  }
  return { entityType: "user", purpose: "staff-profile", field: "image" };
}

function userIdFilter(userId: string): ObjectId | string {
  return /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId;
}

async function getUserImage(userId: string, db: Db): Promise<unknown> {
  const user = await db
    .collection("user")
    .findOne(
      { _id: userIdFilter(userId) } as Document,
      { projection: { image: 1 } },
    );
  return user?.image;
}

async function getMemberPhoto(userId: string, db: Db): Promise<unknown> {
  const profile = await db
    .collection<{ profilePhotoPath?: unknown }>("memberProfiles")
    .findOne({ gymId: GYM_ID, userId }, { projection: { profilePhotoPath: 1 } });
  return profile?.profilePhotoPath;
}

async function getTrainerPhoto(userId: string, db: Db): Promise<unknown> {
  const profile = await db
    .collection<{ profilePhotoPath?: unknown }>("trainerProfiles")
    .findOne({ gymId: GYM_ID, userId }, { projection: { profilePhotoPath: 1 } });
  return profile?.profilePhotoPath;
}

/**
 * Resolves the canonical avatar for the actor. Member and trainer photos live
 * in their existing profile fields; staff avatars use the Better Auth user
 * image. Public trainer photos are allowed, private member/staff photos are
 * always returned as internal authenticated view paths.
 */
export async function resolveAccountImage(input: {
  role: AuthRole;
  userId: string;
  sessionImage?: unknown;
  db?: Db;
}): Promise<string | null> {
  const database = input.db ?? (await getDb());
  if (input.role === "Member") {
    return (
      safeAvatarImage(await getMemberPhoto(input.userId, database)) ??
      safeAvatarImage(await getUserImage(input.userId, database)) ??
      safeAvatarImage(input.sessionImage)
    );
  }
  if (input.role === "Trainer") {
    return (
      safeAvatarImage(await getTrainerPhoto(input.userId, database)) ??
      safeAvatarImage(await getUserImage(input.userId, database)) ??
      safeAvatarImage(input.sessionImage)
    );
  }
  return (
    safeAvatarImage(await getUserImage(input.userId, database)) ??
    safeAvatarImage(input.sessionImage)
  );
}

function assetIdFromReference(value: string): string | null {
  if (!isPrivateStorageImagePath(value)) return null;
  const match = /^\/api\/storage\/assets\/([A-Za-z0-9_-]{8,128})\/view$/.exec(value);
  return match?.[1] ?? null;
}

async function findReferencedAsset(
  value: string,
  target: AvatarTarget,
  actorUserId: string,
  db: Db,
): Promise<StorageAssetRecord | null> {
  const assetId = assetIdFromReference(value);
  if (assetId) return findAsset(assetId, db);
  return findActiveAvatarAsset(target.entityType as "member" | "trainer" | "user", actorUserId, db);
}

async function readReference(input: {
  actor: AuthActor;
  db: Db;
}): Promise<{ store: ReferenceStore; value: string }> {
  const { actor, db } = input;
  if (actor.role === "Member") {
    const photo = await getMemberPhoto(actor.userId, db);
    if (typeof photo === "string" && photo.trim()) {
      return { store: "memberProfiles", value: photo };
    }
    const image = await getUserImage(actor.userId, db);
    return { store: "user", value: typeof image === "string" ? image : "" };
  }
  if (actor.role === "Trainer") {
    const photo = await getTrainerPhoto(actor.userId, db);
    if (typeof photo === "string" && photo.trim()) {
      return { store: "trainerProfiles", value: photo };
    }
    const image = await getUserImage(actor.userId, db);
    return { store: "user", value: typeof image === "string" ? image : "" };
  }
  const image = await getUserImage(actor.userId, db);
  return { store: "user", value: typeof image === "string" ? image : "" };
}

function fieldForStore(store: ReferenceStore): AvatarField {
  return store === "user" ? "image" : "profilePhotoPath";
}

async function resolveUploadStore(actor: AuthActor, db: Db): Promise<ReferenceStore> {
  if (actor.role === "Member") return "memberProfiles";
  if (actor.role === "Trainer") {
    const profile = await db
      .collection("trainerProfiles")
      .findOne({ gymId: GYM_ID, userId: actor.userId }, { projection: { _id: 1 } });
    return profile ? "trainerProfiles" : "user";
  }
  return "user";
}

async function writeReference(input: {
  actorUserId: string;
  store: ReferenceStore;
  field: AvatarField;
  value: string | null;
  db: Db;
}): Promise<boolean> {
  const { actorUserId, store, field, value, db } = input;
  if (store === "user") {
    const result = await db
      .collection("user")
      .updateOne(
        { _id: userIdFilter(actorUserId) } as Document,
        { $set: { [field]: value, updatedAt: new Date() } },
      );
    return result.matchedCount > 0;
  }
  const result = await db
    .collection(store)
    .updateOne(
      { gymId: GYM_ID, userId: actorUserId },
      { $set: { [field]: value ?? "", updatedAt: new Date() } },
    );
  return result.matchedCount > 0;
}

async function restoreReference(input: {
  actorUserId: string;
  store: ReferenceStore;
  field: AvatarField;
  clearedValue: string | null;
  previousValue: string;
  db: Db;
}): Promise<void> {
  const { actorUserId, store, field, clearedValue, previousValue, db } = input;
  const filter =
    store === "user"
      ? ({ _id: userIdFilter(actorUserId), [field]: clearedValue } as Document)
      : { gymId: GYM_ID, userId: actorUserId, [field]: clearedValue };
  await db.collection(store).updateOne(filter, { $set: { [field]: previousValue } });
}

async function supersedePrevious(
  previous: StorageAssetRecord | null,
  replacementAssetId: string,
  db: Db,
): Promise<void> {
  if (!previous || previous.assetId === replacementAssetId) return;
  const references = await findAssetReferences(previous, db);
  if (references.length > 0) return;
  await setAssetStatus(previous.assetId, "superseded", db);
  await storageAssets(db).updateOne(
    { gymId: GYM_ID, assetId: previous.assetId },
    { $set: { supersededByAssetId: replacementAssetId } },
  );
}

/** Uploads and applies a new avatar for the actor only. */
export async function setAccountAvatar(input: {
  actor: AuthActor;
  buffer: Buffer;
  originalFilename: string;
  db?: Db;
}): Promise<StorageAssetSummary> {
  const database = input.db ?? (await getDb());
  const target = avatarTargetForRole(input.actor.role);
  const previous = await findActiveAvatarAsset(
    target.entityType as "member" | "trainer" | "user",
    input.actor.userId,
    database,
  );

  const summary = await uploadImage({
    actorUserId: input.actor.userId,
    purpose: target.purpose,
    entityType: target.entityType,
    entityId: input.actor.userId,
    ownerUserId: input.actor.userId,
    field: target.field,
    buffer: input.buffer,
    originalFilename: input.originalFilename,
    db: database,
  });

  try {
    const store = await resolveUploadStore(input.actor, database);
    const updated = await writeReference({
      actorUserId: input.actor.userId,
      store,
      field: fieldForStore(store),
      value: summary.src,
      db: database,
    });
    if (!updated) throw new Error("The profile picture could not be saved.");
  } catch (error) {
    const orphan = await findAsset(summary.assetId, database);
    if (orphan) {
      await deleteFile(orphan, database).catch(() => undefined);
    }
    throw error;
  }

  await supersedePrevious(previous, summary.assetId, database).catch((error) => {
    console.error(
      "Previous avatar could not be superseded:",
      error instanceof Error ? error.name : "UnknownError",
    );
  });

  return summary;
}

/** Clears the actor's own avatar and removes the asset only if unreferenced. */
export async function clearAccountAvatar(input: {
  actor: AuthActor;
  db?: Db;
}): Promise<void> {
  const database = input.db ?? (await getDb());
  const target = avatarTargetForRole(input.actor.role);
  const reference = await readReference({
    actor: input.actor,
    db: database,
  });
  if (!reference.value) return;

  const asset = await findReferencedAsset(
    reference.value,
    target,
    input.actor.userId,
    database,
  );
  const cleared = await writeReference({
    actorUserId: input.actor.userId,
    store: reference.store,
    field: fieldForStore(reference.store),
    value: null,
    db: database,
  });
  if (!cleared) throw new Error("The profile picture could not be removed.");

  if (!asset) return;

  try {
    await deleteFile(asset, database);
  } catch (error) {
    if (error instanceof StorageInUseError) return;
    await restoreReference({
      actorUserId: input.actor.userId,
      store: reference.store,
      field: fieldForStore(reference.store),
      clearedValue: reference.store === "user" ? null : "",
      previousValue: reference.value,
      db: database,
    }).catch(() => undefined);
    throw error;
  }
}
