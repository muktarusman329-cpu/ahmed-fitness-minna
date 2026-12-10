import type { ObjectId } from "mongodb";
import type {
  DocumentCategory,
  ImagePurpose,
} from "@/config/storage";

export type StorageResourceType = "image" | "raw";
export type StorageDeliveryType = "upload" | "authenticated";
export type StorageVisibility = "public" | "private";
export type StorageAssetStatus = "active" | "deleting" | "deleted" | "superseded";
export type StoragePurpose = ImagePurpose | "document";
export type StorageEntityType = "gymSettings" | "member" | "trainer" | "business" | "user";

export type StorageAssetRecord = {
  _id?: ObjectId;
  gymId: string;
  assetId: string;
  provider: "cloudinary";
  publicId: string;
  version: number | null;
  resourceType: StorageResourceType;
  deliveryType: StorageDeliveryType;
  visibility: StorageVisibility;
  purpose: StoragePurpose;
  folder: string;
  secureUrl: string;
  format: string;
  mimeType: string;
  bytes: number;
  width?: number;
  height?: number;
  originalFilename: string;
  checksum: string;
  ownerUserId: string | null;
  entityType: StorageEntityType;
  entityId: string | null;
  field: string | null;
  documentCategory?: DocumentCategory;
  status: StorageAssetStatus;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  supersededByAssetId?: string;
};

export type StorageAssetSummary = {
  assetId: string;
  purpose: StoragePurpose;
  resourceType: StorageResourceType;
  visibility: StorageVisibility;
  src: string | null;
  width?: number;
  height?: number;
  originalFilename: string;
  bytes: number;
  mimeType: string;
};

export type CloudinaryUploadResult = {
  assetId: string;
  publicId: string;
  version: number | null;
  secureUrl: string;
  format: string;
  bytes: number;
  width?: number;
  height?: number;
  resourceType: StorageResourceType;
  deliveryType: StorageDeliveryType;
};
