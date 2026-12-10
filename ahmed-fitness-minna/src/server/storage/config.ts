import "server-only";

export type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

export class StorageConfigurationError extends Error {
  constructor(message = "Cloud storage is not configured.") {
    super(message);
    this.name = "StorageConfigurationError";
  }
}

const DEFAULT_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
const DEFAULT_PRIVATE_URL_TTL_SECONDS = 300;

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  const configured = [cloudName, apiKey, apiSecret].filter(Boolean).length;
  if (configured === 0) return null;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new StorageConfigurationError(
      "Cloudinary credentials must be configured together.",
    );
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(cloudName)) {
    throw new StorageConfigurationError("Cloudinary cloud name is invalid.");
  }
  return { cloudName, apiKey, apiSecret };
}

export function requireCloudinaryConfig(): CloudinaryConfig {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new StorageConfigurationError(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.",
    );
  }
  return config;
}

export function getStorageLimits() {
  return {
    maxImageBytes: positiveInteger(
      process.env.STORAGE_MAX_IMAGE_BYTES,
      DEFAULT_MAX_IMAGE_BYTES,
    ),
    maxDocumentBytes: positiveInteger(
      process.env.STORAGE_MAX_DOCUMENT_BYTES,
      DEFAULT_MAX_DOCUMENT_BYTES,
    ),
    privateUrlTtlSeconds: Math.min(
      positiveInteger(
        process.env.STORAGE_PRIVATE_URL_TTL_SECONDS,
        DEFAULT_PRIVATE_URL_TTL_SECONDS,
      ),
      3600,
    ),
  };
}
