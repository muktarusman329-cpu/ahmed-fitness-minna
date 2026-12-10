import "server-only";
import { createHash } from "node:crypto";
import {
  requireCloudinaryConfig,
  type CloudinaryConfig,
} from "@/server/storage/config";
import type {
  CloudinaryUploadResult,
  StorageDeliveryType,
  StorageResourceType,
} from "@/server/storage/types";

const CLOUDINARY_API = "https://api.cloudinary.com/v1_1";

export class CloudinaryProviderError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "CloudinaryProviderError";
    this.status = status;
  }
}

type SignableParams = Record<string, string | number | boolean>;

/**
 * Cloudinary signs the alphabetically sorted parameters, excluding file,
 * api_key, resource_type and cloud_name, followed by the API secret.
 */
export function signCloudinaryParams(
  params: SignableParams,
  apiSecret: string,
): string {
  const payload = Object.keys(params)
    .filter(
      (key) =>
        key !== "file" &&
        key !== "api_key" &&
        key !== "resource_type" &&
        key !== "cloud_name" &&
        params[key] !== undefined,
    )
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join("&");
  return createHash("sha1").update(`${payload}${apiSecret}`).digest("hex");
}

function assertCloudinaryResponse(
  value: unknown,
  expected: {
    resourceType: StorageResourceType;
    deliveryType: StorageDeliveryType;
  },
): CloudinaryUploadResult {
  if (typeof value !== "object" || value === null) {
    throw new CloudinaryProviderError("Cloudinary returned an invalid upload response.");
  }
  const record = value as Record<string, unknown>;
  const assetId = typeof record.asset_id === "string" ? record.asset_id : "";
  const publicId = typeof record.public_id === "string" ? record.public_id : "";
  const secureUrl = typeof record.secure_url === "string" ? record.secure_url : "";
  const format = typeof record.format === "string" ? record.format : "";
  const bytes = typeof record.bytes === "number" ? record.bytes : 0;

  // Authenticated (private) assets are never served from their delivery URL, so
  // a missing secure_url is acceptable there. Images always need a format;
  // raw documents derive it from their validated extension.
  const requireSecureUrl = expected.deliveryType === "upload";
  const requireFormat = expected.resourceType === "image";

  if (
    !assetId ||
    !publicId ||
    (requireSecureUrl && !secureUrl.startsWith("https://res.cloudinary.com/")) ||
    (secureUrl && !secureUrl.startsWith("https://res.cloudinary.com/")) ||
    (requireFormat && !format) ||
    !Number.isSafeInteger(bytes) ||
    bytes < 1 ||
    record.resource_type !== expected.resourceType ||
    record.type !== expected.deliveryType
  ) {
    throw new CloudinaryProviderError("Cloudinary returned an incomplete upload response.");
  }

  const width =
    typeof record.width === "number" && Number.isSafeInteger(record.width) && record.width > 0
      ? record.width
      : undefined;
  const height =
    typeof record.height === "number" && Number.isSafeInteger(record.height) && record.height > 0
      ? record.height
      : undefined;

  return {
    assetId,
    publicId,
    version: typeof record.version === "number" ? record.version : null,
    secureUrl,
    format,
    bytes,
    width,
    height,
    resourceType: expected.resourceType,
    deliveryType: expected.deliveryType,
  };
}

export async function uploadCloudinaryBuffer(input: {
  config?: CloudinaryConfig;
  buffer: Buffer;
  mimeType: string;
  publicId: string;
  resourceType: StorageResourceType;
  deliveryType: StorageDeliveryType;
  timestamp?: number;
  fetchImpl?: typeof fetch;
}): Promise<CloudinaryUploadResult> {
  const config = input.config ?? requireCloudinaryConfig();
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const params: SignableParams = {
    public_id: input.publicId,
    timestamp,
    type: input.deliveryType,
  };
  const signature = signCloudinaryParams(params, config.apiSecret);
  const body = new FormData();
  body.set("file", new Blob([new Uint8Array(input.buffer)], { type: input.mimeType }));
  body.set("api_key", config.apiKey);
  body.set("timestamp", String(timestamp));
  body.set("public_id", input.publicId);
  body.set("type", input.deliveryType);
  body.set("signature", signature);

  let response: Response;
  try {
    response = await (input.fetchImpl ?? fetch)(
      `${CLOUDINARY_API}/${encodeURIComponent(config.cloudName)}/${input.resourceType}/upload`,
      {
        method: "POST",
        body,
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    throw new CloudinaryProviderError("Cloudinary upload could not be reached.");
  }

  if (!response.ok) {
    throw new CloudinaryProviderError(
      "Cloudinary rejected the upload.",
      response.status,
    );
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new CloudinaryProviderError("Cloudinary returned malformed upload data.");
  }
  return assertCloudinaryResponse(parsed, {
    resourceType: input.resourceType,
    deliveryType: input.deliveryType,
  });
}

export async function deleteCloudinaryAsset(input: {
  config?: CloudinaryConfig;
  publicId: string;
  resourceType: StorageResourceType;
  deliveryType: StorageDeliveryType;
  timestamp?: number;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const config = input.config ?? requireCloudinaryConfig();
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const invalidate = input.resourceType === "image";
  const params: SignableParams = {
    public_id: input.publicId,
    timestamp,
    type: input.deliveryType,
    invalidate,
  };
  const signature = signCloudinaryParams(params, config.apiSecret);
  const body = new URLSearchParams({
    public_id: input.publicId,
    api_key: config.apiKey,
    timestamp: String(timestamp),
    type: input.deliveryType,
    invalidate: String(invalidate),
    signature,
  });

  let response: Response;
  try {
    response = await (input.fetchImpl ?? fetch)(
      `${CLOUDINARY_API}/${encodeURIComponent(config.cloudName)}/${input.resourceType}/destroy`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    throw new CloudinaryProviderError("Cloudinary deletion could not be reached.");
  }

  if (!response.ok) {
    throw new CloudinaryProviderError(
      "Cloudinary rejected the delete request.",
      response.status,
    );
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new CloudinaryProviderError("Cloudinary returned malformed delete data.");
  }
  const result =
    typeof parsed === "object" && parsed !== null && "result" in parsed
      ? parsed.result
      : null;
  if (result !== "ok" && result !== "not found") {
    throw new CloudinaryProviderError("Cloudinary did not confirm asset deletion.");
  }
}

/**
 * Builds a short-lived Cloudinary private download URL. Cloudinary requires
 * `public_id`, `format` and `timestamp` in the signature; `expires_at` bounds
 * the link lifetime. This URL is only ever used server-side to stream bytes and
 * is never returned to a browser.
 */
export function generatePrivateDownloadUrl(input: {
  config?: CloudinaryConfig;
  publicId: string;
  format: string;
  resourceType: StorageResourceType;
  deliveryType: StorageDeliveryType;
  ttlSeconds: number;
  attachment?: string;
  nowSeconds?: number;
}): { url: string; expiresAt: number } {
  const config = input.config ?? requireCloudinaryConfig();
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expiresAt = now + input.ttlSeconds;
  const params: SignableParams = {
    public_id: input.publicId,
    format: input.format,
    timestamp: now,
    type: input.deliveryType,
    expires_at: expiresAt,
    ...(input.attachment ? { attachment: input.attachment } : {}),
  };
  const signature = signCloudinaryParams(params, config.apiSecret);
  const query = new URLSearchParams({
    public_id: input.publicId,
    format: input.format,
    timestamp: String(now),
    type: input.deliveryType,
    expires_at: String(expiresAt),
    ...(input.attachment ? { attachment: input.attachment } : {}),
    signature,
    api_key: config.apiKey,
  });
  return {
    url: `${CLOUDINARY_API}/${encodeURIComponent(config.cloudName)}/${input.resourceType}/download?${query.toString()}`,
    expiresAt,
  };
}

/**
 * Internal capability only. There is deliberately no route that exposes these
 * credentials or signatures to a browser.
 */
export function generateSignedUpload(input: {
  config?: CloudinaryConfig;
  publicId: string;
  resourceType: StorageResourceType;
  deliveryType: StorageDeliveryType;
  timestamp?: number;
}): {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  resourceType: StorageResourceType;
  deliveryType: StorageDeliveryType;
} {
  const config = input.config ?? requireCloudinaryConfig();
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const params: SignableParams = {
    public_id: input.publicId,
    timestamp,
    type: input.deliveryType,
  };
  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    signature: signCloudinaryParams(params, config.apiSecret),
    publicId: input.publicId,
    resourceType: input.resourceType,
    deliveryType: input.deliveryType,
  };
}
