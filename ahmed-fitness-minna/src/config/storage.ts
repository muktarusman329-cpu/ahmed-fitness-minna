export const IMAGE_PURPOSES = [
  "branding-logo",
  "branding-favicon",
  "website-hero",
  "website-about",
  "website-gallery",
  "website-programs",
  "trainer-profile",
  "member-profile",
  "staff-profile",
] as const;

export type ImagePurpose = (typeof IMAGE_PURPOSES)[number];

export const PRIVATE_IMAGE_PURPOSES = ["member-profile", "staff-profile"] as const;

export type PrivateImagePurpose = (typeof PRIVATE_IMAGE_PURPOSES)[number];

export function isPrivateImagePurpose(purpose: ImagePurpose): purpose is PrivateImagePurpose {
  return (PRIVATE_IMAGE_PURPOSES as readonly string[]).includes(purpose);
}

export const PUBLIC_IMAGE_PURPOSES = [
  "branding-logo",
  "branding-favicon",
  "website-hero",
  "website-about",
  "website-gallery",
  "website-programs",
  "trainer-profile",
] as const;

export type PublicImagePurpose = (typeof PUBLIC_IMAGE_PURPOSES)[number];

export const IMAGE_PURPOSE_FOLDERS: Record<ImagePurpose, string> = {
  "branding-logo": "ahmed-fitness/branding",
  "branding-favicon": "ahmed-fitness/branding",
  "website-hero": "ahmed-fitness/website/hero",
  "website-about": "ahmed-fitness/website/about",
  "website-gallery": "ahmed-fitness/website/gallery",
  "website-programs": "ahmed-fitness/website/programs",
  "trainer-profile": "ahmed-fitness/trainers",
  "member-profile": "ahmed-fitness/members",
  "staff-profile": "ahmed-fitness/staff",
};

export const DOCUMENT_CATEGORIES = [
  "membership",
  "payment-receipt",
  "business",
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_CATEGORY_FOLDERS: Record<DocumentCategory, string> = {
  membership: "ahmed-fitness/documents/membership",
  "payment-receipt": "ahmed-fitness/documents/receipts",
  business: "ahmed-fitness/documents/business",
};

const PRIVATE_STORAGE_IMAGE_PATH =
  /^\/api\/storage\/assets\/([A-Za-z0-9_-]{8,128})\/view$/;

export function isSafeLocalAssetPath(value: string): boolean {
  if (!value) return false;
  try {
    const decoded = decodeURIComponent(value);
    return (
      decoded.startsWith("/") &&
      !decoded.startsWith("//") &&
      !decoded.includes("\\") &&
      !decoded.includes("?") &&
      !decoded.includes("#") &&
      !decoded.split("/").includes("..")
    );
  } catch {
    return false;
  }
}

export function isCloudinaryImageUrl(value: string): boolean {
  if (!value || value.includes("..")) return false;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "res.cloudinary.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return false;
    }
    const segments = url.pathname.split("/").filter(Boolean);
    return (
      segments.length >= 4 &&
      segments[0].length > 0 &&
      segments[1] === "image" &&
      segments[2] === "upload"
    );
  } catch {
    return false;
  }
}

export function isPrivateStorageImagePath(value: string): boolean {
  return PRIVATE_STORAGE_IMAGE_PATH.test(value);
}

export function privateStorageImagePath(assetId: string): string {
  return `/api/storage/assets/${encodeURIComponent(assetId)}/view`;
}

export function isPublicImageReference(value: string): boolean {
  return (
    (isSafeLocalAssetPath(value) && !isPrivateStorageImagePath(value)) ||
    isCloudinaryImageUrl(value)
  );
}

export function isMemberPhotoReference(value: string): boolean {
  return isPublicImageReference(value) || isPrivateStorageImagePath(value);
}

export function isDisplayableImageSource(value: string): boolean {
  return isMemberPhotoReference(value) || isPrivateStorageImagePath(value);
}
