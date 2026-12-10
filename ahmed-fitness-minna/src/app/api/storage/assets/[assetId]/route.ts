import { NextResponse } from "next/server";
import { requireApiActor } from "@/server/authz";
import { writeAuditEntry } from "@/server/identity";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { CloudinaryProviderError } from "@/server/storage/cloudinary";
import { StorageConfigurationError } from "@/server/storage/config";
import { canDeleteAsset } from "@/server/storage/policy";
import {
  deleteFile,
  getFileMetadata,
  StorageInUseError,
} from "@/server/storage/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ assetId: string }> };

const ASSET_ID = /^[A-Za-z0-9_-]{8,128}$/;

export async function DELETE(request: Request, context: RouteContext) {
  const authorization = await requireApiActor(request.headers);
  if ("response" in authorization) return authorization.response;
  const { actor } = authorization;

  const guard = await guardSensitiveMutation(
    request,
    actor.userId,
    "storage-asset-delete",
    20,
    15 * 60 * 1000,
    "Asset deletion is temporarily unavailable.",
    "Too many asset deletions. Try again later.",
  );
  if (guard) return guard;

  const { assetId } = await context.params;
  if (!ASSET_ID.test(assetId)) {
    return NextResponse.json({ ok: false, message: "Asset not found." }, { status: 404 });
  }

  const asset = await getFileMetadata(assetId);
  if (!asset) {
    return NextResponse.json({ ok: false, message: "Asset not found." }, { status: 404 });
  }
  if (asset.status === "deleted") {
    return NextResponse.json(
      { ok: true, message: "Asset already deleted." },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!canDeleteAsset(actor, asset)) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      action: "storage.asset.delete.failed",
      outcome: "blocked",
      changedSections: ["unauthorized"],
    }).catch(() => undefined);
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: asset.entityType === "member" ? asset.entityId ?? undefined : undefined,
    action: "storage.asset.delete.attempted",
    outcome: "success",
  }).catch(() => undefined);

  try {
    await deleteFile(asset);
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: asset.entityType === "member" ? asset.entityId ?? undefined : undefined,
      action: "storage.asset.delete.succeeded",
      outcome: "success",
    }).catch(() => undefined);
    return NextResponse.json(
      { ok: true, message: "Asset deleted." },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: asset.entityType === "member" ? asset.entityId ?? undefined : undefined,
      action: "storage.asset.delete.failed",
      outcome: "failure",
    }).catch(() => undefined);

    if (error instanceof StorageInUseError) {
      return NextResponse.json(
        {
          ok: false,
          message: "This asset is still in use and cannot be deleted.",
          references: error.references,
        },
        { status: 409 },
      );
    }
    if (error instanceof StorageConfigurationError) {
      return NextResponse.json(
        { ok: false, message: "Cloud storage is not configured." },
        { status: 503 },
      );
    }
    if (error instanceof CloudinaryProviderError) {
      return NextResponse.json(
        { ok: false, message: "The provider could not delete the asset. It remains active." },
        { status: 502 },
      );
    }
    console.error(
      "Asset deletion failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "The asset could not be deleted." },
      { status: 503 },
    );
  }
}
