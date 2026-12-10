import "server-only";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import type {
  StorageEntityType,
  StoragePurpose,
  StorageResourceType,
  StorageVisibility,
} from "@/server/storage/types";
import type { DocumentCategory } from "@/config/storage";

/**
 * Pure, database-free descriptor used by the private view/download/delete
 * routes. Keeping this policy pure lets tests assert the exact access matrix for
 * members, trainers, reception staff and administrators.
 */
export type AssetAccessDescriptor = {
  visibility: StorageVisibility;
  ownerUserId: string | null;
  entityType: StorageEntityType;
  entityId: string | null;
  purpose: StoragePurpose;
  documentCategory?: DocumentCategory;
  resourceType: StorageResourceType;
};

export function canViewAsset(actor: AuthActor, asset: AssetAccessDescriptor): boolean {
  if (asset.visibility === "public") return true;
  if (asset.entityType === "user") {
    if (actor.userId === asset.entityId) return true;
    if (actor.role === "Owner") return true;
    if (actor.role === "Administrator") return hasPermission(actor, "staff:read");
    return false;
  }
  if (actor.role === "Owner") return true;

  if (asset.entityType === "member") {
    if (actor.role === "Member") return actor.userId === asset.entityId;
    if (actor.role === "Administrator") {
      if (asset.documentCategory === "payment-receipt") {
        return hasPermission(actor, "payments:read");
      }
      return hasPermission(actor, "members:private:read");
    }
    // Trainers and Reception are never allowed to read private member assets.
    return false;
  }

  if (asset.entityType === "trainer") {
    if (actor.role === "Trainer") return actor.userId === asset.entityId;
    if (actor.role === "Administrator") return hasPermission(actor, "trainers:read");
    return false;
  }

  if (asset.entityType === "business" || asset.entityType === "gymSettings") {
    if (actor.role === "Administrator") return hasPermission(actor, "settings:write");
    return false;
  }

  return false;
}

export function canDeleteAsset(actor: AuthActor, asset: AssetAccessDescriptor): boolean {
  if (asset.entityType === "user") return asset.entityId === actor.userId;
  if (actor.role === "Owner") return true;

  if (asset.entityType === "member") {
    if (actor.role === "Member") {
      return asset.entityId === actor.userId || asset.ownerUserId === actor.userId;
    }
    if (actor.role === "Administrator") return hasPermission(actor, "members:update");
    return false;
  }

  if (asset.entityType === "trainer") {
    if (actor.role === "Administrator") return hasPermission(actor, "trainers:write");
    return false;
  }

  if (asset.entityType === "business" || asset.entityType === "gymSettings") {
    if (actor.role === "Administrator") return hasPermission(actor, "settings:write");
    return false;
  }

  return false;
}

export function canUploadDocument(
  actor: AuthActor,
  category: DocumentCategory,
  entityId: string | null,
): boolean {
  if (category === "business") {
    if (actor.role === "Owner") return true;
    return actor.role === "Administrator" && hasPermission(actor, "settings:write");
  }
  if (actor.role === "Owner") return true;
  if (actor.role === "Member") return entityId === actor.userId;
  if (actor.role === "Administrator") {
    return category === "payment-receipt"
      ? hasPermission(actor, "payments:read")
      : hasPermission(actor, "members:private:read");
  }
  // Trainers and Reception may never upload private member documents.
  return false;
}

export function canUploadForEntity(
  actor: AuthActor,
  entityType: StorageEntityType,
  entityId: string | null,
): boolean {
  if (entityType === "user") return entityId === actor.userId;
  if (actor.role === "Owner") return true;
  if (entityType === "member") {
    if (actor.role === "Member") return entityId === actor.userId;
    if (actor.role === "Administrator") return hasPermission(actor, "members:update");
    return false;
  }
  if (entityType === "trainer") {
    return actor.role === "Administrator" && hasPermission(actor, "trainers:write");
  }
  if (entityType === "business" || entityType === "gymSettings") {
    return actor.role === "Administrator" && hasPermission(actor, "settings:write");
  }
  return false;
}
