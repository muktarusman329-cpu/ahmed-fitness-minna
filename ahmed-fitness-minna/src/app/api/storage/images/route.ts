import { NextResponse } from "next/server";
import {
  IMAGE_PURPOSES,
  type ImagePurpose,
} from "@/config/storage";
import { requireApiActor } from "@/server/authz";
import { writeAuditEntry } from "@/server/identity";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { CloudinaryProviderError } from "@/server/storage/cloudinary";
import { getStorageLimits, StorageConfigurationError } from "@/server/storage/config";
import { readField, readMultipart, StorageRequestError } from "@/server/storage/http";
import { canUploadForEntity } from "@/server/storage/policy";
import { uploadImage } from "@/server/storage/service";
import { StorageValidationError } from "@/server/storage/validation";
import type { StorageEntityType } from "@/server/storage/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEBSITE_PURPOSES = new Set<ImagePurpose>([
  "branding-logo",
  "branding-favicon",
  "website-hero",
  "website-about",
  "website-gallery",
  "website-programs",
]);

function isImagePurpose(value: string): value is ImagePurpose {
  return (IMAGE_PURPOSES as readonly string[]).includes(value);
}

function resolveEntity(
  purpose: ImagePurpose,
  requestedEntityId: string,
): { entityType: StorageEntityType; entityId: string | null; ownerUserId: string | null } {
  if (WEBSITE_PURPOSES.has(purpose)) {
    return { entityType: "gymSettings", entityId: null, ownerUserId: null };
  }
  if (purpose === "trainer-profile") {
    return { entityType: "trainer", entityId: requestedEntityId, ownerUserId: requestedEntityId };
  }
  return { entityType: "member", entityId: requestedEntityId, ownerUserId: requestedEntityId };
}

function failureStatus(error: unknown): number {
  if (error instanceof StorageRequestError) return error.status;
  if (error instanceof StorageValidationError) return 400;
  if (error instanceof StorageConfigurationError) return 503;
  if (error instanceof CloudinaryProviderError) return 502;
  return 503;
}

export async function POST(request: Request) {
  const authorization = await requireApiActor(request.headers);
  if ("response" in authorization) return authorization.response;
  const { actor } = authorization;

  const guard = await guardSensitiveMutation(
    request,
    actor.userId,
    "storage-image-upload",
    20,
    15 * 60 * 1000,
    "Image uploads are temporarily unavailable.",
    "Too many image uploads. Try again later.",
  );
  if (guard) return guard;

  let fields: FormData;
  let file: File;
  try {
    const parsed = await readMultipart(request, getStorageLimits().maxImageBytes);
    fields = parsed.fields;
    file = parsed.file;
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Invalid upload." },
      { status: failureStatus(error) },
    );
  }

  const purpose = readField(fields, "purpose");
  if (!isImagePurpose(purpose)) {
    return NextResponse.json({ ok: false, message: "Unknown image purpose." }, { status: 400 });
  }
  if (purpose === "staff-profile") {
    return NextResponse.json(
      { ok: false, message: "Use your account profile picture settings." },
      { status: 400 },
    );
  }
  const requestedEntityId = readField(fields, "entityId");
  const field = readField(fields, "field") || null;
  const entity = resolveEntity(purpose, requestedEntityId);

  if (!canUploadForEntity(actor, entity.entityType, entity.entityId)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }
  if (entity.entityType !== "gymSettings" && !entity.entityId) {
    return NextResponse.json({ ok: false, message: "A target entity is required." }, { status: 400 });
  }

  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: entity.entityType === "member" ? entity.entityId ?? undefined : undefined,
    action: "storage.image.upload.attempted",
    changedSections: [purpose],
    outcome: "success",
  }).catch(() => undefined);

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const asset = await uploadImage({
      actorUserId: actor.userId,
      purpose,
      entityType: entity.entityType,
      entityId: entity.entityId,
      ownerUserId: entity.ownerUserId,
      field,
      buffer,
      originalFilename: (file.name || `${purpose}.img`).slice(0, 200),
    });
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: entity.entityType === "member" ? entity.entityId ?? undefined : undefined,
      action: "storage.image.upload.succeeded",
      changedSections: [purpose],
      outcome: "success",
    }).catch(() => undefined);
    return NextResponse.json(
      { ok: true, asset },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: entity.entityType === "member" ? entity.entityId ?? undefined : undefined,
      action: "storage.image.upload.failed",
      changedSections: [purpose],
      outcome: "failure",
    }).catch(() => undefined);
    console.error(
      "Image upload failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof StorageValidationError
            ? error.message
            : "The image could not be uploaded.",
      },
      { status: failureStatus(error) },
    );
  }
}
