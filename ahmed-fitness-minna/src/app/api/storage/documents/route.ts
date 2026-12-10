import { NextResponse } from "next/server";
import {
  DOCUMENT_CATEGORIES,
  type DocumentCategory,
} from "@/config/storage";
import { requireApiActor } from "@/server/authz";
import { writeAuditEntry } from "@/server/identity";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { CloudinaryProviderError } from "@/server/storage/cloudinary";
import { getStorageLimits, StorageConfigurationError } from "@/server/storage/config";
import { readField, readMultipart, StorageRequestError } from "@/server/storage/http";
import { canUploadDocument } from "@/server/storage/policy";
import { uploadDocument } from "@/server/storage/service";
import { StorageValidationError } from "@/server/storage/validation";
import type { StorageEntityType } from "@/server/storage/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isDocumentCategory(value: string): value is DocumentCategory {
  return (DOCUMENT_CATEGORIES as readonly string[]).includes(value);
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
    "storage-document-upload",
    10,
    15 * 60 * 1000,
    "Document uploads are temporarily unavailable.",
    "Too many document uploads. Try again later.",
  );
  if (guard) return guard;

  let fields: FormData;
  let file: File;
  try {
    const parsed = await readMultipart(request, getStorageLimits().maxDocumentBytes);
    fields = parsed.fields;
    file = parsed.file;
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Invalid upload." },
      { status: failureStatus(error) },
    );
  }

  const category = readField(fields, "category");
  if (!isDocumentCategory(category)) {
    return NextResponse.json({ ok: false, message: "Unknown document category." }, { status: 400 });
  }
  const requestedEntityId = readField(fields, "entityId");
  const field = readField(fields, "field") || null;

  const entityType: StorageEntityType = category === "business" ? "business" : "member";
  const entityId = category === "business" ? null : requestedEntityId;
  if (category !== "business" && !entityId) {
    return NextResponse.json({ ok: false, message: "A member is required for this document." }, { status: 400 });
  }

  if (!canUploadDocument(actor, category, entityId)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: entityId ?? undefined,
    action: "storage.document.upload.attempted",
    changedSections: [category],
    outcome: "success",
  }).catch(() => undefined);

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const asset = await uploadDocument({
      actorUserId: actor.userId,
      category,
      entityType,
      entityId,
      ownerUserId: entityId,
      field,
      buffer,
      originalFilename: (file.name || "document").slice(0, 200),
    });
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: entityId ?? undefined,
      action: "storage.document.upload.succeeded",
      changedSections: [category],
      outcome: "success",
    }).catch(() => undefined);
    return NextResponse.json(
      { ok: true, asset },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: entityId ?? undefined,
      action: "storage.document.upload.failed",
      changedSections: [category],
      outcome: "failure",
    }).catch(() => undefined);
    console.error(
      "Document upload failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof StorageValidationError
            ? error.message
            : "The document could not be uploaded.",
      },
      { status: failureStatus(error) },
    );
  }
}
